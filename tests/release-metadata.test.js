import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('NEXUS PERSONAL release metadata is synchronized for v1.19.0', async () => {
  const [packageText, lockText, html, changelog, readme, guide] = await Promise.all([
    read('../package.json'), read('../package-lock.json'), read('../public/index.html'),
    read('../CHANGELOG.md'), read('../README.md'), read('../PANDUAN_PERSONAL.md')
  ]);
  const pkg = JSON.parse(packageText), lock = JSON.parse(lockText);
  assert.equal(pkg.version, '1.19.0');
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.ok(html.includes('PERSONAL WORKSPACE · v1.19.0'));
  assert.ok(html.includes("appVersion:'1.19.0'"));
  assert.ok(html.includes("['asisten','Asisten AI','ai']"));
  assert.ok(changelog.startsWith('# Changelog\n\n## 1.19.0 — Local Agent Conversation Memory'));
  assert.ok(readme.includes('Versi 1.19.0'));
  assert.ok(readme.includes('Asisten AI generatif lokal'));
  assert.ok(readme.includes('Project Intelligence lokal v1.12.0'));
  assert.ok(readme.includes('AI Agent Core v1.13.0'));
  assert.ok(guide.includes('AI Agent Core v1.13.0'));
  assert.ok(guide.includes('Project Intelligence lokal'));
  assert.ok(changelog.includes('Local Project Intelligence foundation'));
  assert.ok(guide.includes('Panduan NEXUS PERSONAL 1.18.0'));
  assert.ok(html.includes('<link rel="manifest" href="manifest.webmanifest">'));
  assert.ok(html.includes("navigator.serviceWorker.register('./service-worker.js'"));
  assert.ok(readme.includes('Android tanpa Termux (PWA'));
  assert.ok(readme.includes('https://sihotangjesse-cloud.github.io/nexus-ai-company/'));
  assert.ok(guide.includes('Menjalankan NEXUS di Android tanpa Termux (PWA)'));
  assert.ok(guide.includes('GGUF'));
  assert.ok(html.includes('<script src="local-workspace.js"></script>'));
  assert.ok(html.includes('<script src="github-reader.js"></script>'));
  assert.ok(html.includes('<script src="project-intelligence.js"></script>'));
  assert.ok(html.includes('<script src="agent-memory.js"></script>'));
  assert.ok(html.includes('<script src="agent-core.js"></script>'));
  assert.ok(html.includes('<script src="sena-local.js"></script>'));
  assert.ok(readme.includes('Sena Team Leader lokal v1.18.0'));
  assert.ok(guide.includes('Sena Team Leader lokal v1.18.0'));
  assert.ok(changelog.includes('public/agent-memory.js'));
  assert.ok(changelog.includes('conversationContext'));
  assert.ok(changelog.includes('public/sena-local.js'));
  assert.ok(html.includes('<script src="browser-workspace.js"></script>'));
  assert.ok(html.includes('<script src="web-research.js"></script>'));
  assert.ok(html.includes("['web-research','Web Research','search']"));
  assert.ok(readme.includes('Browser Web Research v1.15.0'));
  assert.ok(guide.includes('Browser Web Research v1.15.0'));
  assert.ok(html.includes("['browser-workspace','Browser Workspace','tasks']"));
  assert.ok(html.includes('<script src="local-agent.js"></script>'));
  assert.ok(readme.includes('Browser Project Workspace v1.14.0'));
  assert.ok(guide.includes('Browser Project Workspace v1.14.0'));
  assert.ok(readme.includes('Local AI Agent + Web Research v1.15.0'));
  assert.ok(readme.includes('web_search'));
  assert.ok(readme.includes('Hanya kata kunci pencarian'));
  assert.ok(guide.includes('Pencarian menerima kata kunci 2–180 karakter'));
  assert.ok(guide.includes('DuckDuckGo'));
  assert.ok(guide.includes('Menggunakan Local AI Agent + Web Research v1.15.0'));
  assert.ok(changelog.includes('Local AI Agent Tool Loop'));
  assert.ok(html.includes("['github','GitHub','tasks']"));
  assert.ok(readme.includes('GitHub Explorer publik hanya-baca'));
  assert.ok(html.includes("['workspace','File Workspace','tasks']"));
  assert.ok(readme.includes('File Workspace lokal v1.7.0'));
  assert.ok(guide.includes('File Workspace lokal pada Android'));

  assert.ok(readme.includes('8 usulan aktif dan total 8 MB'));
  assert.ok(guide.includes('8 usulan aktif dan total 8 MB'));
  assert.ok(guide.includes('metadata 12 usulan selesai terbaru'));
  assert.ok(readme.includes('Persetujuan dan pembatalan dilakukan secara atomik'));
  assert.ok(guide.includes('Persetujuan dan pembatalan diperiksa dalam transaksi IndexedDB'));
  assert.ok(changelog.startsWith('# Changelog\n\n## 1.19.0 — Local Agent Conversation Memory'));
});
