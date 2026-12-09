import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const [html, manifestText, worker, icon, deployWorkflow] = await Promise.all([
  read('../public/index.html'), read('../public/manifest.webmanifest'),
  read('../public/service-worker.js'), read('../public/icons/nexus-icon.svg'),
  read('../.github/workflows/deploy-pages.yml')
]);
const manifest = JSON.parse(manifestText);

test('PWA manifest describes a standalone app with a local icon', () => {
  assert.equal(manifest.name, 'NEXUS PERSONAL');
  assert.equal(manifest.short_name, 'NEXUS');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.theme_color, '#081126');
  assert.equal(manifest.icons[0].src, 'icons/nexus-icon.svg');
  assert.equal(manifest.icons[0].sizes, 'any');
  assert.match(icon, /<svg[\s>]/);
  assert.match(icon, /viewBox="0 0 512 512"/);
});

test('App registers a scoped service worker and retains one inline application script', () => {
  assert.ok(html.includes('<link rel="manifest" href="manifest.webmanifest">'));
  assert.ok(html.includes("navigator.serviceWorker.register('./service-worker.js'"));
  const inlineScripts = html.match(/<script(?![^>]*\bsrc=)[^>]*>/g) || [];
  assert.equal(inlineScripts.length, 1);
});

test('Service worker caches only the same-origin shell and skips workspace API responses', () => {
  assert.match(worker, /new URL\(self\.registration\.scope\)/);
  assert.match(worker, /request\.method !== 'GET'/);
  assert.match(worker, /url\.origin !== self\.location\.origin/);
  assert.match(worker, /relativePath\.startsWith\('__nexus\/'\)/);
  assert.match(worker, /request\.mode === 'navigate'/);
  assert.match(worker, /SHELL_FILES/);
  assert.ok(worker.includes("'project-intelligence.js'"));
  assert.ok(worker.includes("'agent-core.js'"));
  assert.ok(worker.includes("'browser-workspace.js'"));
  assert.ok(worker.includes("'web-research.js'"));
  assert.ok(html.includes('<script src="web-research.js"></script>'));
  assert.ok(html.includes('<script src="browser-workspace.js"></script>'));
  assert.doesNotMatch(worker, /https?:\/\//);
});

test('Pages deployment publishes only public static files with minimum permissions', () => {
  assert.match(deployWorkflow, /branches:\s*\[main\]/);
  assert.match(deployWorkflow, /contents:\s*read/);
  assert.match(deployWorkflow, /pages:\s*write/);
  assert.match(deployWorkflow, /id-token:\s*write/);
  assert.match(deployWorkflow, /uses:\s*actions\/upload-pages-artifact@v4/);
  assert.match(deployWorkflow, /path:\s*public/);
  assert.match(deployWorkflow, /uses:\s*actions\/deploy-pages@v4/);
  assert.doesNotMatch(deployWorkflow, /secrets\.|GEMINI_API_KEY|npm publish/i);
});
