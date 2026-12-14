import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

await import('../public/sena-local.js');
const sena = globalThis.NexusSenaLocal;

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
const start = script.indexOf('async function delegate(');
const end = script.indexOf('\nasync function talkToEmployee', start);
assert.ok(start >= 0 && end > start, 'delegate function must exist');
const source = script.slice(start, end);

const ST = ['Belum dikerjakan', 'Sedang dikerjakan', 'Dalam pemeriksaan', 'Selesai'];
const E = ['sena:Sena:Team Leader', 'nara:Nara:Market Researcher', 'kata:Kata:Copywriter', 'juno:Juno:Creative Director', 'arka:Arka:Marketing Manager', 'rupa:Rupa:Art Director']
  .map((row) => { const [id, n, r] = row.split(':'); return { id, n, r }; });
const LONG = 'Hasil kerja spesialis yang cukup panjang dan konkret untuk lolos pemeriksaan Sena. ';

function harness(apiResult) {
  const S = { chats: {}, tasks: [], log: [] };
  const verified = [];
  const push = (key, from, text) => { (S.chats[key] ||= []).push({ f: from, t: text }); };
  const addTask = (title, employee, priority, due, status, note) => {
    const task = { t: title, emp: employee, st: status, h: [{ t: note }], result: '', brief: '' };
    S.tasks.unshift(task);
    return task;
  };
  const api = async () => apiResult;
  const delegate = new Function('push', 'save', 'render', 'api', 'markAIVerified', 'dk', 'addTask', 'ST', 'em', 'log', 'markAIFailed',
    `${source}; return delegate;`)(
    push, () => {}, () => {}, api, (model) => verified.push(model), () => '', addTask, ST,
    (id) => E.find((e) => e.id === id), (entry) => S.log.push(entry), () => {}
  );
  return { S, verified, delegate, api };
}

test('delegate with the local Sena transport stores review tasks, disclosure and the final report', async () => {
  const engine = {
    calls: 0,
    async createChatCompletion() {
      this.calls += 1;
      const text = this.calls <= 2 ? LONG + this.calls : 'Laporan akhir Sena untuk CEO: ringkasan, hal yang harus diverifikasi, dan langkah berikutnya.';
      return { choices: [{ message: { content: text }, finish_reason: 'stop' }] };
    }
  };
  const { S, verified, delegate } = harness({});
  await delegate('Riset pasar dan tulis caption toko kopi', [], (_path, payload) => sena.run({ engine, message: payload.message }));
  assert.equal(S.tasks.length, 2);
  assert.ok(S.tasks.every((t) => t.st === ST[2] && t.reviewed === false && t.result.length > 60));
  assert.ok(S.tasks.every((t) => /simulasi peran/.test(t.h[0].t)));
  const senaLines = S.chats.company.filter((m) => m.f === 'sena').map((m) => m.t).join('\n');
  assert.match(senaLines, /satu model lokal/);
  assert.match(senaLines, /Sintesis Sena untuk CEO/);
  assert.deepEqual(verified, [], 'jalur lokal tidak menandai backend AI sebagai terverifikasi');
});

test('delegate with the local transport reports failure honestly and creates no misleading task', async () => {
  const engine = { async createChatCompletion() { throw new Error('memori penuh'); } };
  const { S, delegate } = harness({});
  await delegate('Riset pasar kopi', [], (_path, payload) => sena.run({ engine, message: payload.message }));
  assert.equal(S.tasks.length, 0);
  assert.ok(S.chats.company.some((m) => m.f === 'system' && /memori penuh/.test(m.t)));
  assert.ok(S.chats.company.some((m) => m.f === 'system' && /belum dapat menyusun sintesis|belum menyelesaikan/i.test(m.t)));
});

test('default delegate path still uses the backend api and marks it verified', async () => {
  const { S, verified, delegate } = harness({ summary: 'Rencana', model: 'm1', assignments: [{ employeeId: 'nara', taskTitle: 'T', taskBrief: 'B', success: true, response: 'Hasil.' }] });
  await delegate('Riset', []);
  assert.deepEqual(verified, ['m1']);
  assert.equal(S.tasks.length, 1);
  assert.match(S.tasks[0].h[0].t, /Hasil AI tersimpan/);
});

test('index.html wires local Sena only when a model is loaded and keeps the offline template fallback', () => {
  assert.ok(html.includes('<script src="sena-local.js"></script>'));
  assert.match(script, /function senaLocalReady\(\)\{return PERSONAL_OFFLINE_MODE&&!!LOCAL_AI\.engine/);
  const handler = script.indexOf("if(PERSONAL_OFFLINE_MODE){if(key==='company'&&senaLocalReady())");
  assert.ok(handler > 0);
  assert.ok(handler < script.indexOf('offlineAssistantReply(key,b)', handler), 'jalur Sena lokal harus sebelum template');
  assert.match(script, /await delegate\(b,\[\],localSenaTransport\)/);
  assert.match(script, /LOCAL_AI\.busy=true;try\{await window\.NexusAgent\.run\(f,LOCAL_AI\.engine\)\}finally\{LOCAL_AI\.busy=false/);
});

test('service worker precaches the Sena module and api() is still blocked in offline mode', async () => {
  const sw = await readFile(new URL('../public/service-worker.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("'sena-local.js'"));
  const apiStart = html.indexOf('async function api(path,payload){');
  const body = html.slice(apiStart, html.indexOf('async function refreshAIStatus', apiStart));
  assert.ok(body.indexOf('if(PERSONAL_OFFLINE_MODE)throw new Error') < body.indexOf('fetch('));
});
