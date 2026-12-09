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
