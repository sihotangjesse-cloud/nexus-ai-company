import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

await import('../public/browser-workspace.js');
await import('../public/agent-core.js');
const agentTools = globalThis.NexusAgentCore.allowedTools;
const core = globalThis.NexusBrowserWorkspaceCore;
const source = await readFile(new URL('../public/browser-workspace.js', import.meta.url), 'utf8');

test('browser workspace accepts ordinary web project paths and a safe gitignore file', () => {
  assert.equal(core.validatePath('index.html'), 'index.html');
  assert.equal(core.validatePath('src/app.js'), 'src/app.js');
  assert.equal(core.validatePath('.gitignore'), '.gitignore');
  assert.equal(core.validatePath('docs/README.md'), 'docs/README.md');
});

test('browser workspace blocks traversal, hidden secrets, binary files, and unsafe paths', () => {
  for (const path of [
    '../index.html', 'src/../index.html', '/index.html', 'src\\app.js',
    '.env', '.env.production', '.ssh/id_rsa', '.git/config',
    'node_modules/pkg/index.js', '.npmrc', 'image.exe', 'empty', 'src//app.js'
  ]) {
    assert.throws(() => core.validatePath(path), undefined, path);
  }
});

test('browser workspace validates UTF-8 size and rejects binary content', () => {
  assert.equal(core.validateContent('console.log("aman");'), 'console.log("aman");');
  assert.throws(() => core.validateContent('data\u0000binary'), /biner/i);
  assert.throws(() => core.validateContent('x'.repeat(core.limits.maxFileBytes + 1)), /256 KB/i);
  assert.throws(() => core.validateContent(''), /kosong/i);
});

test('HTML preview uses a restrictive CSP that blocks scripts and network access', () => {
  const html = core.previewDocument('<!doctype html><html><head></head><body><script>alert(1)</script><h1>Demo</h1></body></html>', 'body{color:red}');
  assert.match(html, /script-src 'none'/);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /<style>body\{color:red\}<\/style>/);
  assert.match(source, /sandbox=""/);
  assert.match(source, /referrerpolicy="no-referrer"/);
});

test('ZIP export writes valid uncompressed local and central directory records with UTF-8 paths', async () => {
  const blob = core.createZip([{ path: 'src/halaman.html', content: '<h1>Halo</h1>' }]);
  assert.equal(blob.type, 'application/zip');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const nameLength = view.getUint16(26, true);
  const dataLength = view.getUint32(18, true);
  const name = new TextDecoder().decode(bytes.slice(30, 30 + nameLength));
  const data = new TextDecoder().decode(bytes.slice(30 + nameLength, 30 + nameLength + dataLength));
  assert.equal(name, 'src/halaman.html');
  assert.equal(data, '<h1>Halo</h1>');
  const centralOffset = 30 + nameLength + dataLength;
  assert.equal(view.getUint32(centralOffset, true), 0x02014b50);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
});

test('ZIP checksum uses the standard CRC-32 test vector', () => {
  assert.equal(core.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('workspace limits stay small enough for a personal browser project', () => {
  assert.equal(core.limits.maxFiles, 60);
  assert.equal(core.limits.maxProposalFiles, 10);
  assert.equal(core.limits.maxProjectBytes, 2 * 1024 * 1024);
});

test('local Agent exposes browser workspace tools for no-Termux project work', () => {
  for (const name of [
    'browser_project_list',
    'browser_project_create',
    'browser_workspace_list',
    'browser_workspace_read',
    'browser_workspace_propose_write'
  ]) assert.ok(agentTools.includes(name), name + ' must be allowed');
});

test('proposal queue enforces a global count limit before writing', () => {
  const pending = Array.from({ length: core.limits.maxPendingProposals }, (_, index) => ({
    id: 'p-' + index,
    status: 'pending',
    entries: [{ path: 'index.html', before: '', after: 'ok' }]
  }));
  assert.throws(
    () => core.validateProposalCapacity(pending, { entries: [{ path: 'next.html', before: '', after: 'ok' }] }),
    /Maksimal 8 usulan aktif/
  );
  assert.equal(core.validateProposalCapacity(pending.slice(0, -1), { entries: [] }).pendingCount, 7);
});

test('proposal queue counts UTF-8 bytes and enforces its total retained-content budget', () => {
  const multibyte = { entries: [{ path: 'é', before: '你', after: 'a' }] };
  assert.equal(core.proposalSizeBytes(multibyte), 6);
  const nearLimit = {
    status: 'pending',
    entries: [{ path: 'index.html', before: '', after: 'x'.repeat(core.limits.maxPendingProposalBytes) }]
  };
  assert.throws(
    () => core.validateProposalCapacity([nearLimit], { entries: [{ path: 'next.html', before: '', after: 'x' }] }),
    /melebihi batas 8 MB/
  );
});

test('resolved proposals retain compact metadata without duplicate file contents', () => {
  const compact = core.compactResolvedProposal({
    id: 'proposal-1',
    projectId: 'project-1',
    createdAt: 100,
    appliedAt: 200,
    status: 'applied',
    entries: [
      { path: 'index.html', before: 'private old content', after: 'new content' },
      { path: 'src/app.js', before: '', after: 'console.log(1)' }
    ]
  });
  assert.equal(compact.status, 'applied');
  assert.equal(compact.entryCount, 2);
  assert.deepEqual(compact.paths, ['index.html', 'src/app.js']);
  assert.equal(compact.appliedAt, 200);
  assert.equal(Object.hasOwn(compact, 'entries'), false);
  assert.equal(JSON.stringify(compact).includes('private old content'), false);
});

test('workspace exposes bounded active proposal storage and compact history', () => {
  assert.equal(core.limits.maxPendingProposals, 8);
  assert.equal(core.limits.maxPendingProposalBytes, 8 * 1024 * 1024);
  assert.equal(core.limits.maxResolvedProposalHistory, 12);
  assert.match(source, /request\.onsuccess = function \(\) \{/);
  assert.match(source, /store\.delete\(item\.id\)/);
});


function fakeWorkspaceTransaction(records) {
  const stores = {};
  for (const name of ['projects', 'files', 'proposals']) {
    stores[name] = new Map((records[name] || []).map((item) => [item.id, structuredClone(item)]));
  }
  let pending = 0;
  let aborted = false;
  let completionQueued = false;
  const tx = {
    __nexusError: null,
    oncomplete: null,
    onabort: null,
    onerror: null,
    abort() {
      if (aborted) return;
      aborted = true;
      queueMicrotask(() => tx.onabort?.({ target: tx }));
    },
    objectStore(name) {
      const store = stores[name];
      assert.ok(store, 'unexpected store ' + name);
      const schedule = (operation) => {
        const request = { result: undefined, onsuccess: null, onerror: null };
        pending += 1;
        queueMicrotask(() => {
          if (!aborted) {
            try {
              request.result = operation();
              request.onsuccess?.({ target: request });
            } catch (error) {
              tx.__nexusError = error;
              tx.abort();
            }
          }
          pending -= 1;
          queueMicrotask(() => {
            if (!aborted && pending === 0 && !completionQueued) {
              completionQueued = true;
              tx.oncomplete?.({ target: tx });
            }
          });
        });
        return request;
      };
      return {
        get(key) { return schedule(() => structuredClone(store.get(String(key)) || null)); },
        getAll() { return schedule(() => [...store.values()].map((item) => structuredClone(item))); },
        put(value) {
          return schedule(() => {
            if (!value || typeof value.id !== 'string') throw new Error('record id required');
            store.set(value.id, structuredClone(value));
            return value.id;
          });
        },
        add(value) {
          return schedule(() => {
            if (store.has(value.id)) throw new Error('duplicate key');
            store.set(value.id, structuredClone(value));
            return value.id;
          });
        },
        delete(key) { return schedule(() => store.delete(String(key))); }
      };
    },
    snapshot() {
      return Object.fromEntries(Object.entries(stores).map(([name, store]) => [
        name, [...store.values()].map((item) => structuredClone(item))
      ]));
    }
  };
  return tx;
}

function executeFakeTransaction(records, operation) {
  return new Promise((resolve, reject) => {
    const tx = fakeWorkspaceTransaction(records);
    let value;
    tx.oncomplete = () => resolve({ value, records: tx.snapshot() });
    tx.onabort = () => reject(tx.__nexusError || new Error('Transaction aborted'));
    tx.onerror = () => reject(tx.__nexusError || new Error('Transaction failed'));
    operation(tx, (next) => { value = next; });
  });
}

function proposalRecords(overrides = {}) {
  const project = { id: 'project-1', name: 'Sample', createdAt: 1, updatedAt: 1 };
  const file = {
    id: 'project-1::index.html', projectId: 'project-1',
    path: 'index.html', content: '<h1>Old</h1>', size: 14, updatedAt: 1
  };
  const proposal = {
    id: 'proposal-1', projectId: 'project-1', createdAt: 2, status: 'pending',
    entries: [{ path: 'index.html', action: 'update', before: '<h1>Old</h1>', after: '<h1>New</h1>' }]
  };
  return {
    projects: [project],
    files: [file],
    proposals: [proposal],
    ...overrides
  };
}

test('apply transaction reads proposal, project, and files before writing them in one transaction', async () => {
  const result = await executeFakeTransaction(proposalRecords(), (tx, setValue) => {
    core.applyProposalInTransaction(tx, 'proposal-1', 500, setValue);
  });
  assert.deepEqual(result.value, { projectId: 'project-1', files: ['index.html'] });
  assert.equal(result.records.files[0].content, '<h1>New</h1>');
  assert.equal(result.records.projects[0].updatedAt, 500);
  assert.equal(result.records.proposals[0].status, 'applied');
  assert.equal(Object.hasOwn(result.records.proposals[0], 'entries'), false);
});

test('a second approval of the same proposal is rejected after the first transaction commits', async () => {
  const first = await executeFakeTransaction(proposalRecords(), (tx, setValue) => {
    core.applyProposalInTransaction(tx, 'proposal-1', 500, setValue);
  });
  await assert.rejects(
    executeFakeTransaction(first.records, (tx, setValue) => {
      core.applyProposalInTransaction(tx, 'proposal-1', 600, setValue);
    }),
    /Usulan tidak ditemukan atau sudah diproses/
  );
  assert.equal(first.records.files[0].content, '<h1>New</h1>');
});

test('stale updates abort without overwriting a file changed by another tab', async () => {
  const records = proposalRecords();
  records.files[0].content = '<h1>Changed elsewhere</h1>';
  await assert.rejects(
    executeFakeTransaction(records, (tx, setValue) => {
      core.applyProposalInTransaction(tx, 'proposal-1', 500, setValue);
    }),
    /berubah sejak usulan dibuat/
  );
  assert.equal(records.files[0].content, '<h1>Changed elsewhere</h1>');
  assert.equal(records.proposals[0].status, 'pending');
});

test('a stale create proposal cannot replace a file created in another tab', async () => {
  const records = proposalRecords();
  records.proposals[0].entries = [{
    path: 'new-page.html', action: 'create', before: '', after: '<h1>New page</h1>'
  }];
  records.files.push({
    id: 'project-1::new-page.html', projectId: 'project-1',
    path: 'new-page.html', content: '<h1>Owned by other tab</h1>', size: 23, updatedAt: 3
  });
  await assert.rejects(
    executeFakeTransaction(records, (tx, setValue) => {
      core.applyProposalInTransaction(tx, 'proposal-1', 500, setValue);
    }),
    /sudah dibuat di tab lain/
  );
  assert.equal(records.files[1].content, '<h1>Owned by other tab</h1>');
});

test('apply and cancel compete on the proposal status inside their write transactions', async () => {
  const cancelled = await executeFakeTransaction(proposalRecords(), (tx, setValue) => {
    core.cancelProposalInTransaction(tx, 'proposal-1', 700, setValue);
  });
  assert.equal(cancelled.records.proposals[0].status, 'cancelled');
  await assert.rejects(
    executeFakeTransaction(cancelled.records, (tx, setValue) => {
      core.applyProposalInTransaction(tx, 'proposal-1', 800, setValue);
    }),
    /Usulan tidak ditemukan atau sudah diproses/
  );
  await assert.rejects(
    executeFakeTransaction(cancelled.records, (tx, setValue) => {
      core.cancelProposalInTransaction(tx, 'proposal-1', 900, setValue);
    }),
    /Usulan tidak ditemukan atau sudah diproses/
  );
});

test('apply plan enforces project count and byte limits using the transactional file snapshot', () => {
  const proposal = {
    id: 'proposal-large', projectId: 'project-1', status: 'pending',
    entries: [{ path: 'new.html', action: 'create', before: '', after: '<h1>New</h1>' }]
  };
  const fullProject = Array.from({ length: core.limits.maxFiles }, (_, index) => ({
    id: 'project-1::page-' + index + '.html', projectId: 'project-1',
    path: 'page-' + index + '.html', content: '<p>ok</p>', size: 9, updatedAt: 1
  }));
  assert.throws(
    () => core.buildProposalApplyPlan(proposal, { id: 'project-1' }, fullProject, 1000),
    /maksimal 60 file|Batas 60 file/
  );
  const oversized = [{
    id: 'project-1::index.html', projectId: 'project-1',
    path: 'index.html', content: 'x'.repeat(core.limits.maxProjectBytes), size: core.limits.maxProjectBytes
  }];
  assert.throws(
    () => core.buildProposalApplyPlan(proposal, { id: 'project-1' }, oversized, 1000),
    /Batas 2 MB/
  );
});

test('workspace approval code no longer performs stale pre-transaction reads', () => {
  const applyStart = source.indexOf('async function applyProposal(proposalId)');
  const applyEnd = source.indexOf('async function cancelProposal(proposalId)', applyStart);
  const cancelEnd = source.indexOf('async function refresh()', applyEnd);
  const applyCode = source.slice(applyStart, applyEnd);
  const cancelCode = source.slice(applyEnd, cancelEnd);
  assert.match(applyCode, /withTransaction\\(\\['files', 'projects', 'proposals'\\], 'readwrite'/);
  assert.ok(applyCode.includes("withTransaction(['files', 'projects', 'proposals'], 'readwrite'"));
  assert.ok(applyCode.includes('applyProposalInTransaction(tx,'));
  assert.doesNotMatch(applyCode, /getRecord\(|getProject\(|listFiles\(/);
  assert.ok(cancelCode.includes("withTransaction(['proposals'], 'readwrite'"));
  assert.ok(cancelCode.includes('cancelProposalInTransaction(tx,'));
  assert.doesNotMatch(cancelCode, /getRecord\(/);
});
