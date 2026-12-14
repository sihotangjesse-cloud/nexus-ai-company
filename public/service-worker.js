'use strict';

const CACHE_NAME = 'nexus-personal-shell-v1.19.0';
const APP_SCOPE = new URL(self.registration.scope);
const SHELL_FILES = ['', 'index.html', 'manifest.webmanifest', 'local-workspace.js', 'github-reader.js', 'project-intelligence.js', 'browser-workspace.js', 'web-research.js', 'agent-memory.js', 'agent-core.js', 'sena-local.js', 'local-agent.js', 'icons/nexus-icon.svg'];

function scopedUrl(path) { return new URL(path, APP_SCOPE).href; }

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then((cache) => cache.addAll(SHELL_FILES.map(scopedUrl)))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys
      .filter((key) => key.startsWith('nexus-personal-shell-') && key !== CACHE_NAME)
      .map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(APP_SCOPE.pathname)) return;
  const relativePath = url.pathname.slice(APP_SCOPE.pathname.length);
  if (relativePath.startsWith('__nexus/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(scopedUrl('index.html'), copy));
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(scopedUrl('index.html'));
      return cached || caches.match(scopedUrl(''));
    }));
    return;
  }

  if (!/\.(?:js|svg|webmanifest)$/.test(relativePath)) return;
  event.respondWith(caches.match(request).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    });
  }));
});
