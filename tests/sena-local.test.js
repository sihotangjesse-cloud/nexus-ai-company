import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildSynthesisPrompt as serverSynthesisPrompt, selectAssignments } from '../workflow.js';

await import('../public/sena-local.js');
const sena = globalThis.NexusSenaLocal;

const LONG = 'Hasil kerja spesialis yang cukup panjang dan konkret untuk lolos pemeriksaan Sena. ';

function engineFrom(handler) {
  const calls = [];
  return {
    calls,
    async createChatCompletion(options) {
      calls.push(options);
      const out = await handler(options, calls.length - 1);
      if (out instanceof Error) throw out;
      const body = typeof out === 'string' ? { content: out } : out;
      return { choices: [{ message: { content: body.content }, finish_reason: body.finish_reason || 'stop' }] };
    }
  };
}

test('routing picks specialists by keyword, at most three, never Sena, falls back to Nara', () => {
  assert.deepEqual(sena.routeSpecialists('Tolong riset pasar dan kompetitor toko kopi', 3).ids[0], 'nara');
  const web = sena.routeSpecialists('Buat landing page toko kopi', 3);
  assert.ok(web.ids.includes('juno') && web.ids.includes('kata') && web.ids.includes('rupa'));
  const many = sena.routeSpecialists('riset pasar, konsep kreatif, tulis caption, strategi pemasaran, biaya, storyboard video, desain logo', 3);
  assert.equal(many.ids.length, 3);
  assert.ok(!many.ids.includes('sena'));
  const none = sena.routeSpecialists('halo apa kabar', 3);
  assert.deepEqual(none, { ids: ['nara'], fallback: true });
  assert.equal(sena.routeSpecialists('riset desain video biaya', 1).ids.length, 1);
});

test('plan output is accepted unchanged by the server-side selectAssignments validator', () => {
  const plan = sena.planAssignments('Buat landing page toko kopi dengan logo', 3);
  const employees = Object.fromEntries(Object.entries(sena.specialists).map(([id, s]) => [id, { name: s.name, role: s.role }]));
  employees.sena = { name: 'Sena', role: 'Team Leader' };
  const accepted = selectAssignments({ assignments: plan.assignments }, employees, 'x', 3);
  assert.deepEqual(accepted.map((a) => a.employeeId), plan.assignments.map((a) => a.employeeId));
  assert.ok(plan.assignments.every((a) => a.taskBrief.includes('Instruksi CEO:')));
});

test('specialist prompts stay in sync with the legacy backend roster in server.js', async () => {
  const server = await readFile(new URL('../server.js', import.meta.url), 'utf8');
  for (const [id, spec] of Object.entries(sena.specialists)) {
    assert.ok(server.includes(spec.prompt), `prompt ${id} harus sama dengan server.js`);
    assert.ok(server.includes(spec.role), `peran ${id} harus ada di server.js`);
  }
});

test('buildSynthesisPrompt matches workflow.js for short inputs', () => {
  const employees = Object.fromEntries(Object.entries(sena.specialists).map(([id, s]) => [id, { name: s.name, role: s.role }]));
  const input = {
    message: 'Riset pasar kopi', summary: 'Rencana Sena: Nara',
    assignments: [
      { employeeId: 'nara', taskTitle: 'Riset', success: true, response: 'Hasil riset.' },
      { employeeId: 'arka', taskTitle: 'Kampanye', success: false, error: 'Gagal' }
    ]
  };
  assert.equal(sena.buildSynthesisPrompt(input), serverSynthesisPrompt({ ...input, employees }));
});

test('full run: plan, specialists, check, synthesis; simulated role play is disclosed', async () => {
  const statuses = [];
  const engine = engineFrom((options, index) => (index < 2 ? LONG + 'ke-' + index : 'Ringkasan temuan, hal yang harus diverifikasi, dan langkah berikutnya untuk CEO.'));
  const result = await sena.run({ engine, message: 'Riset pasar dan tulis caption toko kopi', onStatus: (s) => statuses.push(s) });
  assert.equal(result.simulated, true);
  assert.equal(result.model, 'local-gguf');
  assert.equal(result.planner, 'rules');
  assert.equal(result.assignments.length, 2);
  assert.ok(result.assignments.every((a) => a.success === true && a.response.length > 60));
  assert.equal(engine.calls.length, 3, '2 spesialis + 1 sintesis');
  assert.equal(result.synthesisSource, 'model');
  assert.match(result.summary, /satu model lokal/);
  assert.ok(statuses.some((s) => /menyusun rencana/.test(s)) && statuses.some((s) => /laporan akhir/.test(s)));
  assert.equal(engine.calls[0].messages[0].role, 'system');
  assert.ok(engine.calls.every((c) => c.max_tokens <= 320));
});

test('too-short output is retried once, then accepted when the retry is good', async () => {
  const engine = engineFrom((options, index) => (index === 0 ? 'ok' : index === 1 ? LONG : 'Laporan akhir yang cukup panjang untuk CEO, berisi ringkasan dan langkah berikutnya.'));
  const result = await sena.run({ engine, message: 'riset pasar kopi' });
  assert.equal(result.assignments[0].success, true);
  assert.equal(result.assignments[0].check.retried, true);
  assert.equal(result.retriesUsed, 1);
  assert.match(engine.calls[1].messages[1].content, /Hasil sebelumnya bermasalah/);
});

test('a specialist that still fails after the single retry is reported as not finished', async () => {
  const engine = engineFrom(() => 'ok');
  const result = await sena.run({ engine, message: 'riset pasar kopi', maxRetries: 1 });
  assert.equal(result.assignments[0].success, false);
  assert.match(result.assignments[0].error, /tidak lolos pemeriksaan/);
  assert.equal(result.synthesis, null);
  assert.match(result.synthesisError, /tidak ada hasil spesialis/i);
  assert.equal(engine.calls.length, 2, 'satu percobaan awal + satu revisi, tanpa sintesis');
});

test('engine failure stops remaining specialists without throwing and reports honestly', async () => {
  const engine = engineFrom(() => new Error('memori penuh'));
  const result = await sena.run({ engine, message: 'riset pasar, tulis caption, strategi pemasaran' });
  assert.equal(result.assignments.length, 3);
  assert.match(result.assignments[0].error, /memori penuh/);
  assert.ok(result.assignments.slice(1).every((a) => /Dilewati/.test(a.error)));
  assert.equal(engine.calls.length, 1);
  assert.ok(result.synthesisError);
});

test('empty synthesis falls back to a clearly labelled automatic report', async () => {
  const engine = engineFrom((options, index) => (index === 0 ? LONG : ''));
  const result = await sena.run({ engine, message: 'riset pasar kopi' });
  assert.equal(result.synthesisSource, 'fallback');
  assert.match(result.synthesis, /disusun otomatis tanpa model/);
  assert.equal(result.synthesisError, null);
  assert.equal(result.assignments[0].success, true);
});

test('truncated output is kept but marked, repeated lines are removed', async () => {
  const loop = 'Baris berulang yang sama.\n'.repeat(6) + LONG;
  const engine = engineFrom((options, index) => (index === 0 ? { content: loop, finish_reason: 'length' } : 'Laporan akhir yang cukup panjang untuk CEO, berisi ringkasan dan langkah berikutnya.'));
  const result = await sena.run({ engine, message: 'riset pasar kopi' });
  const text = result.assignments[0].response;
  assert.equal(text.split('Baris berulang yang sama.').length - 1, 1);
  assert.match(text, /terpotong oleh batas panjang/);
  assert.equal(result.assignments[0].check.truncated, true);
});

test('run rejects a missing engine and too-short instructions before any model call', async () => {
  await assert.rejects(() => sena.run({ message: 'riset' }), /Model lokal belum dimuat/);
  await assert.rejects(() => sena.run({ engine: engineFrom(() => LONG), message: ' ' }), /minimal 2 karakter/);
});

test('worst-case prompts stay inside the 2048-token budget (character estimate)', async () => {
  const big = 'x'.repeat(5000);
  const engine = engineFrom((options, index) => (index < 3 ? 'y'.repeat(3000) : 'Laporan akhir yang cukup panjang untuk CEO, berisi ringkasan dan langkah berikutnya.'));
  await sena.run({ engine, message: 'riset pasar tulis caption strategi pemasaran ' + big, context: big, maxSpecialists: 3 });
  const sizes = engine.calls.map((c) => c.messages.reduce((n, m) => n + m.content.length, 0));
  sizes.forEach((chars, i) => assert.ok(chars + 3 * 320 <= 2048 * 3 - 600, `panggilan ${i}: ${chars} karakter terlalu besar`));
  assert.ok(Math.max(...sizes) <= 3600, 'prompt terbesar: ' + Math.max(...sizes));
});
