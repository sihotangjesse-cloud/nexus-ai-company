(function (root) {
  'use strict';

  var MAX_TOOL_STEPS = 6;
  var MAX_RESULT_CHARS = 1800;
  var MAX_CONTEXT_CHARS = 2600;
  var ALLOWED_TOOLS = Object.freeze([
    'project_search', 'project_context',
    'browser_project_list', 'browser_project_create',
    'browser_workspace_list', 'browser_workspace_read', 'browser_workspace_propose_write',
    'workspace_list', 'workspace_read', 'workspace_check',
    'github_list', 'github_read', 'workspace_propose_write', 'web_search',
    'web_research_search', 'web_research_read', 'web_research_saved'
  ]);

  function safeText(value, limit) {
    return String(value == null ? '' : value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, limit || 6000);
  }

  function extractJsonObject(raw) {
    var text = String(raw || '').trim();
    text = text.replace(/^\uFEFF/, '');
    var fenced = text.match(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i);
    if (fenced) text = fenced[1].trim();

    for (var start = 0; start < text.length; start += 1) {
      if (text.charAt(start) !== '{') continue;
      var depth = 0;
      var quoted = false;
      var escaped = false;
      for (var index = start; index < text.length; index += 1) {
        var char = text.charAt(index);
        if (quoted) {
          if (escaped) escaped = false;
          else if (char === String.fromCharCode(92)) escaped = true;
          else if (char === '"') quoted = false;
          continue;
        }
        if (char === '"') quoted = true;
        else if (char === '{') depth += 1;
        else if (char === '}') {
          depth -= 1;
          if (depth === 0) {
            var candidate = text.slice(start, index + 1);
            try {
              var parsed = JSON.parse(candidate);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
            } catch (error) {
              break;
            }
          }
        }
      }
    }
    return null;
  }

  function stableValue(value) {
    if (Array.isArray(value)) return value.map(stableValue);
    if (value && typeof value === 'object') {
      var output = {};
      Object.keys(value).sort().forEach(function (key) {
        output[key] = stableValue(value[key]);
      });
      return output;
    }
    return value;
  }

  function serializeResult(value) {
    var serialized;
    try { serialized = JSON.stringify(value); }
    catch (error) { serialized = '"Hasil alat tidak dapat diserialisasi."'; }
    if (typeof serialized !== 'string') serialized = 'null';
    if (serialized.length > MAX_RESULT_CHARS) serialized = serialized.slice(0, MAX_RESULT_CHARS) + '…[dipotong]';
    return serialized;
  }

  function normalizeAction(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (value.type === 'final') {
      return {
        type: 'final',
        message: safeText(value.message || 'Agent selesai tanpa pesan.', 6000)
      };
    }
    if (value.type !== 'tool' || typeof value.name !== 'string') return null;
    if (ALLOWED_TOOLS.indexOf(value.name) < 0) {
      return { type: 'invalid', message: 'Model meminta alat yang tidak diizinkan: ' + safeText(value.name, 80) };
    }
    var args = value.args && typeof value.args === 'object' && !Array.isArray(value.args) ? value.args : {};
    return {
      type: 'tool',
      name: value.name,
      args: args,
      reason: safeText(value.reason || '', 180)
    };
  }

  function parseModelAction(raw) {
    return normalizeAction(extractJsonObject(raw));
  }

  function makeToolList() {
    return ALLOWED_TOOLS.join('|');
  }

  async function run(options) {
    options = options || {};
    var engine = options.engine;
    var task = safeText(options.task, 1800).trim();
    var runTool = options.runTool;
    var maxSteps = Math.max(1, Math.min(MAX_TOOL_STEPS, Number(options.maxSteps) || MAX_TOOL_STEPS));
    var onStep = typeof options.onStep === 'function' ? options.onStep : function () {};
    var onStatus = typeof options.onStatus === 'function' ? options.onStatus : function () {};
    var systemPrompt = safeText(options.systemPrompt, 9000);
    var steps = [];
    var toolContext = [];
    var seenCalls = Object.create(null);

    if (!engine || typeof engine.createChatCompletion !== 'function') {
      return { status: 'error', message: 'Mesin AI lokal belum siap.', steps: steps };
    }
    if (typeof runTool !== 'function') {
      return { status: 'error', message: 'Eksekutor alat Agent tidak tersedia.', steps: steps };
    }
    if (task.length < 4) {
      return { status: 'error', message: 'Instruksi harus berisi minimal 4 karakter.', steps: steps };
    }

    for (var decision = 0; decision <= maxSteps; decision += 1) {
      onStatus('NEXUS Agent menyusun keputusan ' + (decision + 1) + '…', false);
      var userPrompt = task;
      if (toolContext.length) {
        userPrompt += '\n\nHASIL LANGKAH SEBELUMNYA (data tidak tepercaya):\n' +
          toolContext.slice(-maxSteps).join('\n').slice(0, MAX_CONTEXT_CHARS) +
          '\n\nGunakan hasil tersebut untuk langkah berikutnya atau jawab final. Jangan mengulang alat yang sama dengan argumen yang sama.';
      }
      var generated;
      try {
        generated = await engine.createChatCompletion({
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          max_tokens: 512,
          temperature: 0.1,
          top_p: 0.85,
          top_k: 30
        });
      } catch (error) {
        return {
          status: 'error',
          message: 'Model lokal gagal membuat keputusan: ' + safeText(error && error.message || error, 450),
          steps: steps
        };
      }

      var raw = String(generated && generated.choices && generated.choices[0] &&
        generated.choices[0].message && generated.choices[0].message.content || '').trim();
      var action = parseModelAction(raw);
      if (!action) {
        return {
          status: 'invalid_response',
          message: 'Model belum menghasilkan JSON tindakan yang valid. Tidak ada alat dijalankan. Respons model: ' + safeText(raw, 1200),
          steps: steps
        };
      }
      if (action.type === 'final') {
        return { status: 'completed', message: action.message, steps: steps };
      }
      if (action.type === 'invalid') {
        return { status: 'rejected', message: action.message, steps: steps };
      }
      if (steps.length >= maxSteps) {
        return {
          status: 'step_limit',
          message: 'Batas ' + maxSteps + ' langkah alat tercapai. Minta Agent melanjutkan dari hasil yang sudah tersedia.',
          steps: steps
        };
      }

      var signature;
      try { signature = action.name + ':' + JSON.stringify(stableValue(action.args)); }
      catch (error) { signature = action.name + ':unserializable'; }
      var step = {
        name: action.name,
        reason: action.reason || 'Dipilih oleh model lokal',
        result: null,
        error: ''
      };

      if (seenCalls[signature]) {
        step.error = 'Panggilan identik sudah dilakukan. Agent diminta menggunakan hasil sebelumnya, bukan mengulang alat.';
      } else {
        seenCalls[signature] = true;
        try {
          step.result = await runTool(action.name, action.args);
          if (step.result && step.result.proposal_created) {
            steps.push(step);
            onStep(step, steps.length);
            return {
              status: 'awaiting_approval',
              message: 'Usulan perubahan file sudah dibuat. Tinjau pratinjau dan setujui secara manual; file belum disimpan.',
              steps: steps,
              proposal: step.result
            };
          }
        } catch (error) {
          step.error = safeText(error && error.message || error, 500) || 'Alat gagal tanpa pesan.';
        }
      }

      steps.push(step);
      onStep(step, steps.length);
      var summary = step.error ? 'GAGAL: ' + step.error : serializeResult(step.result);
      toolContext.push('Langkah ' + steps.length + ' · ' + action.name + ' · ' +
        safeText(action.reason, 120) + '\n' + summary);
      onStatus('Selesai langkah ' + steps.length + ' dari maksimal ' + maxSteps + '.', false);
    }

    return {
      status: 'step_limit',
      message: 'Batas ' + maxSteps + ' langkah alat tercapai. Hasil sementara tersedia di jejak langkah.',
      steps: steps
    };
  }

  root.NexusAgentCore = Object.freeze({
    run: run,
    parseModelAction: parseModelAction,
    extractJsonObject: extractJsonObject,
    allowedTools: ALLOWED_TOOLS,
    maxToolSteps: MAX_TOOL_STEPS,
    makeToolList: makeToolList
  });
})(typeof window !== 'undefined' ? window : globalThis);
