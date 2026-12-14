import test from 'node:test';
import assert from 'node:assert/strict';

await import('../public/agent-core.js');
const core = globalThis.NexusAgentCore;

function fakeEngine(actions, capture) {
  let index = 0;
  return {
    async createChatCompletion(options) {
      capture?.(options, index);
      const action = actions[index++];
      if (action instanceof Error) throw action;
      return { choices: [{ message: { content: typeof action === 'string' ? action : JSON.stringify(action) } }] };
    },
    get calls() { return index; }
  };
}

const prompt = 'Kamu adalah NEXUS Agent. Balas hanya JSON berisi type tool atau final.';

test('Agent parser accepts a balanced JSON object even when strings contain braces', () => {
  const parsed = core.parseModelAction('Berikut tindakan: {"type":"final","message":"File {index.js} sudah diperiksa."} selesai');
  assert.equal(parsed.type, 'final');
  assert.equal(parsed.message, 'File {index.js} sudah diperiksa.');
});

test('Agent parser handles fenced JSON and rejects malformed or unknown tool calls', () => {
  assert.equal(core.parseModelAction('```json\n{"type":"final","message":"Selesai"}\n```').message, 'Selesai');
  assert.equal(core.parseModelAction('bukan JSON'), null);
  assert.equal(core.parseModelAction('{"type":"tool","name":"shell_exec","args":{}}').type, 'invalid');
  assert.ok(core.allowedTools.includes('project_search'));
  assert.ok(core.allowedTools.includes('web_research_search'));
  assert.ok(core.allowedTools.includes('web_research_read'));
  assert.ok(core.allowedTools.includes('web_research_saved'));
});

test('Agent can execute multiple different tools and includes earlier results in the next decision', async () => {
  let secondPrompt = '';
  const engine = fakeEngine([
    { type: 'tool', name: 'project_search', args: { query: 'website toko' }, reason: 'Cari proyek' },
    { type: 'tool', name: 'project_context', args: { project_id: '42' }, reason: 'Baca detail proyek' },
    { type: 'final', message: 'Proyek ditemukan dan konteksnya sudah dibaca.' }
  ], (options, index) => {
    if (index === 1) secondPrompt = options.messages[1].content;
  });
  const calls = [];
  const result = await core.run({
    engine, task: 'Analisis perkembangan website toko saya', systemPrompt: prompt,
    runTool: async (name, args) => { calls.push({ name, args }); return { ok: true, name }; },
    maxSteps: 6
  });
  assert.equal(result.status, 'completed');
  assert.equal(calls.length, 2);
  assert.equal(result.steps.length, 2);
  assert.match(secondPrompt, /project_search/);
  assert.match(result.message, /konteksnya sudah dibaca/);
});

test('Agent blocks duplicate calls with identical arguments and asks the model to continue', async () => {
  const engine = fakeEngine([
    { type: 'tool', name: 'project_search', args: { query: 'website toko' } },
    { type: 'tool', name: 'project_search', args: { query: 'website toko' } },
    { type: 'final', message: 'Saya menggunakan hasil pencarian sebelumnya.' }
  ]);
  let toolCalls = 0;
  const result = await core.run({
    engine, task: 'Cari proyek website toko', systemPrompt: prompt,
    runTool: async () => { toolCalls += 1; return { totalMatches: 2 }; }
  });
  assert.equal(result.status, 'completed');
  assert.equal(toolCalls, 1);
  assert.match(result.steps[1].error, /Panggilan identik/);
});

test('Agent stops at an approval proposal before making another model or tool call', async () => {
  const engine = fakeEngine([
    { type: 'tool', name: 'workspace_propose_write', args: { path: 'index.html', action: 'create' } },
    { type: 'final', message: 'Should not run' }
  ]);
  let calls = 0;
  const result = await core.run({
    engine, task: 'Buat kerangka website sederhana', systemPrompt: prompt,
    runTool: async () => { calls += 1; return { proposal_created: true, approval_required: true, path: 'index.html' }; }
  });
  assert.equal(result.status, 'awaiting_approval');
  assert.equal(calls, 1);
  assert.equal(engine.calls, 1);
  assert.match(result.message, /belum disimpan/);
});

test('Agent does not execute an unknown tool and reports a rejected action', async () => {
  const engine = fakeEngine([{ type: 'tool', name: 'terminal', args: { command: 'anything' } }]);
  let calls = 0;
  const result = await core.run({
    engine, task: 'Kerjakan sesuatu sekarang', systemPrompt: prompt,
    runTool: async () => { calls += 1; return {}; }
  });
  assert.equal(result.status, 'rejected');
  assert.equal(calls, 0);
  assert.match(result.message, /tidak diizinkan/);
});

test('Agent limits itself to six tool steps but allows one final synthesis decision', async () => {
  const actions = Array.from({ length: 6 }, (_, i) => ({
    type: 'tool', name: 'project_search', args: { query: 'project ' + i }
  }));
  actions.push({ type: 'final', message: 'Ringkasan enam langkah.' });
  const engine = fakeEngine(actions);
  let calls = 0;
  const result = await core.run({
    engine, task: 'Cari konteks enam pekerjaan saya', systemPrompt: prompt,
    runTool: async () => { calls += 1; return { ok: true }; }
  });
  assert.equal(result.status, 'completed');
  assert.equal(calls, 6);
  assert.equal(engine.calls, 7);
  assert.equal(result.steps.length, 6);
});

test('Agent recovers from a failed read tool by feeding the error into the next decision', async () => {
  let secondPrompt = '';
  const engine = fakeEngine([
    { type: 'tool', name: 'workspace_read', args: { path: 'README.md' } },
    { type: 'final', message: 'File tidak tersedia; saya jelaskan kendalanya.' }
  ], (options, index) => {
    if (index === 1) secondPrompt = options.messages[1].content;
  });
  const result = await core.run({
    engine, task: 'Baca README proyek', systemPrompt: prompt,
    runTool: async () => { throw new Error('Jembatan lokal tidak aktif.'); }
  });
  assert.equal(result.status, 'completed');
  assert.match(result.steps[0].error, /Jembatan lokal tidak aktif/);
  assert.match(secondPrompt, /GAGAL/);
});

test('Agent reports malformed output and model failures without running tools', async () => {
  let calls = 0;
  const malformed = await core.run({
    engine: fakeEngine(['Saya tidak mengerti']),
    task: 'Bantu proyek saya', systemPrompt: prompt,
    runTool: async () => { calls += 1; return {}; }
  });
  assert.equal(malformed.status, 'invalid_response');
  const failed = await core.run({
    engine: fakeEngine([new Error('Model memori penuh')]),
    task: 'Bantu proyek saya', systemPrompt: prompt,
    runTool: async () => { calls += 1; return {}; }
  });
  assert.equal(failed.status, 'error');
  assert.equal(calls, 0);
  assert.match(failed.message, /memori penuh/);
});

test('Agent accepts only a positive bounded tool-step limit', async () => {
  const engine = fakeEngine([
    { type: 'tool', name: 'project_search', args: { query: 'one' } },
    { type: 'tool', name: 'project_search', args: { query: 'two' } },
    { type: 'final', message: 'Selesai.' }
  ]);
  let calls = 0;
  const result = await core.run({
    engine, task: 'Lakukan dua pencarian proyek', systemPrompt: prompt, maxSteps: 2,
    runTool: async () => { calls += 1; return {}; }
  });
  assert.equal(result.status, 'completed');
  assert.equal(calls, 2);
});

test('Agent keeps the newest tool result in the next decision when the context budget is exceeded', async () => {
  let fourthPrompt = '';
  const engine = fakeEngine([
    { type: 'tool', name: 'project_search', args: { query: 'q1' } },
    { type: 'tool', name: 'project_search', args: { query: 'q2' } },
    { type: 'tool', name: 'project_search', args: { query: 'q3' } },
    { type: 'final', message: 'Selesai membaca tiga hasil.' }
  ], (options, index) => {
    if (index === 3) fourthPrompt = options.messages[1].content;
  });
  const result = await core.run({
    engine, task: 'Cari tiga hal berbeda', systemPrompt: prompt,
    runTool: async (_name, args) => ({ marker: 'MARKER_' + args.query, pad: 'x'.repeat(2500) })
  });
  assert.equal(result.status, 'completed');
  assert.match(fourthPrompt, /MARKER_q3/, 'hasil langkah terbaru harus tetap ada');
  assert.match(fourthPrompt, /\[dipotong\]/);
  const context = fourthPrompt.split('data tidak tepercaya):\n')[1].split('\n\nGunakan hasil')[0];
  assert.ok(context.length <= 2600, 'konteks alat tidak boleh melebihi 2600 karakter');
});

test('buildToolContext returns entries oldest-to-newest, drops the oldest first and never exceeds the budget', () => {
  const entries = ['A'.repeat(900), 'B'.repeat(900), 'C'.repeat(900)];
  const out = core.buildToolContext(entries, 1500);
  assert.ok(out.length <= 1500);
  assert.ok(out.includes('C'.repeat(900)), 'entri terbaru utuh');
  assert.ok(out.indexOf('B') < out.indexOf('C'));
  assert.ok(!out.includes('A'), 'entri tertua dibuang lebih dulu');
  assert.equal(core.buildToolContext(['ringkas', 'pendek'], 2600), 'ringkas\npendek');
  const tiny = core.buildToolContext(['Z'.repeat(5000)], 300);
  assert.ok(tiny.length <= 300 && tiny.endsWith('[dipotong]'));
  assert.equal(core.buildToolContext([], 100), '');
});

test('Claim guard flags actions that no Agent tool can perform and keeps the run completed', async () => {
  const engine = fakeEngine([
    { type: 'final', message: 'Perubahan sudah di-commit dan berhasil di-push ke GitHub.' }
  ]);
  const result = await core.run({
    engine, task: 'Perbaiki bug lalu simpan', systemPrompt: prompt, runTool: async () => ({})
  });
  assert.equal(result.status, 'completed');
  assert.match(result.message, /^Perubahan sudah di-commit/);
  assert.match(result.message, /Peringatan verifikasi NEXUS/);
  assert.equal(result.verification.toolSteps, 0);
  assert.equal(result.verification.warnings.length, 1);
});

test('Claim guard flags file-save and code-execution claims, but not negated statements', () => {
  assert.equal(core.claimWarnings('File index.html sudah disimpan di workspace.', []).length, 1);
  assert.equal(core.claimWarnings('Saya telah menjalankan tes proyek dan semuanya lulus.', []).length, 1);
  assert.deepEqual(core.claimWarnings('Tidak ada alat untuk commit atau push ke GitHub.', []), []);
  assert.deepEqual(core.claimWarnings('Belum ada file yang disimpan; usulan menunggu persetujuan.', []), []);
  assert.deepEqual(core.claimWarnings('Proyek ditemukan dan konteksnya sudah dibaca.', []), []);
});

test('Claim guard accepts a project-creation claim only after browser_project_create succeeded', () => {
  const claim = 'Proyek baru sudah dibuat di workspace browser.';
  assert.equal(core.claimWarnings(claim, []).length, 1);
  assert.equal(core.claimWarnings(claim, [{ name: 'browser_project_create', error: '' }]).length, 0);
  assert.equal(core.claimWarnings(claim, [{ name: 'browser_project_create', error: 'gagal' }]).length, 1);
});

test('Completed runs report verification counts for successful and failed tool steps', async () => {
  const engine = fakeEngine([
    { type: 'tool', name: 'project_search', args: { query: 'a' } },
    { type: 'tool', name: 'workspace_read', args: { path: 'x.md' } },
    { type: 'final', message: 'Satu alat berhasil, satu gagal.' }
  ]);
  const result = await core.run({
    engine, task: 'Cari dan baca', systemPrompt: prompt,
    runTool: async (name) => { if (name === 'workspace_read') throw new Error('bridge mati'); return { ok: true }; }
  });
  assert.deepEqual(result.verification, { toolSteps: 2, succeeded: 1, failed: 1, warnings: [] });
  assert.equal(result.message, 'Satu alat berhasil, satu gagal.');
});

test('Local Agent system prompt lines are joined with real newlines, not a literal backslash-n', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../public/local-agent.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\]\.join\('\\\\n'\)/);
  assert.match(source, /\]\.join\('\\n'\);\s*\n\s*var result = await window\.NexusAgentCore\.run/);
});
