(function (root) {
  'use strict';

  var DB_NAME = 'nexus-personal-browser-workspace';
  var DB_VERSION = 1;
  var MAX_FILES = 60;
  var MAX_FILE_BYTES = 256 * 1024;
  var MAX_PROJECT_BYTES = 2 * 1024 * 1024;
  var MAX_PROPOSAL_FILES = 10;
  var MAX_PENDING_PROPOSALS = 8;
  var MAX_PENDING_PROPOSAL_BYTES = 8 * 1024 * 1024;
  var MAX_RESOLVED_PROPOSALS = 12;
  var TEXT_EXTENSIONS = new Set([
    'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx',
    'json', 'md', 'txt', 'svg', 'xml', 'yml', 'yaml', 'webmanifest',
    'csv', 'gitignore'
  ]);
  var BLOCKED_NAMES = new Set([
    '.git', 'node_modules', '.env', '.env.local', '.env.production',
    '.ssh', '.venv', 'venv', '__pycache__', '.npmrc', '.pypirc',
    'id_rsa', 'id_ed25519', 'credentials', 'secrets', 'private_key'
  ]);
  var state = {
    ready: false,
    loading: true,
    status: '',
    statusError: false,
    projects: [],
    activeProjectId: '',
    files: [],
    selectedPath: '',
    content: '',
    proposals: [],
    previewSource: ''
  };
  var dbPromise = null;

  function fail(message) { throw new Error(message); }
  function textBytes(value) { return new TextEncoder().encode(String(value == null ? '' : value)); }
  function cleanText(value, limit) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .slice(0, limit || 5000);
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
    });
  }
  function notify() {
    root.dispatchEvent(new Event('nexus-browser-workspace-updated'));
  }
  function setStatus(message, isError) {
    state.status = String(message || '');
    state.statusError = !!isError;
  }
  function makeId(prefix) {
    var value = root.crypto && typeof root.crypto.randomUUID === 'function'
      ? root.crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    return prefix + '-' + value;
  }
  function validateProjectName(value) {
    var name = String(value || '').trim();
    if (name.length < 2 || name.length > 80) fail('Nama proyek harus berisi 2–80 karakter.');
    if (/[\u0000-\u001f<>]/.test(name)) fail('Nama proyek mengandung karakter yang tidak diizinkan.');
    return name;
  }
  function validatePath(value) {
    var path = String(value || '').trim();
    if (!path || path.length > 180 || path.startsWith('/') || path.indexOf('\\') >= 0 ||
        path.indexOf('\u0000') >= 0 || path.indexOf(':') >= 0) {
      fail('Path harus relatif, maksimal 180 karakter, dan tidak boleh memakai garis miring awal atau backslash.');
    }
    var parts = path.split('/');
    if (parts.some(function (part) {
      var lower = part.toLowerCase();
      if (!part || part === '.' || part === '..' || BLOCKED_NAMES.has(lower) ||
          /^(?:credentials?|secrets?|tokens?)(?:[._-]|$)/i.test(lower) ||
          /^(?:id_rsa|id_ed25519|service[-_]?account|private[-_]?key)/i.test(lower)) return true;
      if (part.charAt(0) === '.' && lower !== '.gitignore') return true;
      return false;
    })) fail('Path traversal, file tersembunyi, atau file sensitif diblokir.');
    var name = parts[parts.length - 1];
    var dot = name.lastIndexOf('.');
    var extension = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
    if (!extension || !TEXT_EXTENSIONS.has(extension)) {
      fail('Hanya file teks proyek yang didukung: HTML, CSS, JS/TS, JSON, Markdown, SVG, YAML, dan sejenisnya.');
    }
    return path;
  }
  function validateContent(value) {
    if (typeof value !== 'string' || !value.trim()) fail('Konten file tidak boleh kosong.');
    var bytes = textBytes(value).byteLength;
    if (bytes > MAX_FILE_BYTES) fail('Ukuran setiap file dibatasi 256 KB.');
    if (value.indexOf('\u0000') >= 0) fail('Konten file mengandung karakter biner yang tidak didukung.');
    return value;
  }
  function openDatabase() {
    if (dbPromise) return dbPromise;
    if (!root.indexedDB) return Promise.reject(new Error('Browser ini tidak menyediakan IndexedDB. Gunakan browser modern yang mendukung penyimpanan lokal.'));
    dbPromise = new Promise(function (resolve, reject) {
      var request;
      try { request = root.indexedDB.open(DB_NAME, DB_VERSION); }
      catch (error) { reject(error); return; }
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('proposals')) db.createObjectStore('proposals', { keyPath: 'id' });
      };
      request.onsuccess = function () {
        var db = request.result;
        db.onversionchange = function () { db.close(); dbPromise = null; };
        resolve(db);
      };
      request.onerror = function () {
        dbPromise = null;
        reject(request.error || new Error('Database browser tidak dapat dibuka.'));
      };
      request.onblocked = function () {
        dbPromise = null;
        reject(new Error('Penyimpanan sedang dipakai tab lain. Tutup tab NEXUS duplikat lalu muat ulang.'));
      };
    });
    return dbPromise;
  }
  function withTransaction(storeNames, mode, setup) {
    return openDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        var value;
        try { tx = db.transaction(storeNames, mode); }
        catch (error) { reject(error); return; }
        tx.oncomplete = function () { resolve(value); };
        tx.onerror = function () { reject(tx.__nexusError || tx.error || new Error('Transaksi penyimpanan gagal.')); };
        tx.onabort = function () { reject(tx.__nexusError || tx.error || new Error('Transaksi penyimpanan dibatalkan.')); };
        try {
          setup(tx, function (next) { value = next; });
        } catch (error) {
          tx.__nexusError = error;
          try { tx.abort(); } catch (ignored) { reject(error); }
        }
      });
    });
  }
  function readAll(storeName) {
    return withTransaction([storeName], 'readonly', function (tx, setValue) {
      var request = tx.objectStore(storeName).getAll();
      request.onsuccess = function () { setValue(request.result || []); };
    });
  }
  function getRecord(storeName, id) {
    return withTransaction([storeName], 'readonly', function (tx, setValue) {
      var request = tx.objectStore(storeName).get(String(id));
      request.onsuccess = function () { setValue(request.result || null); };
    });
  }
  async function getProject(id) {
    var project = await getRecord('projects', id);
    if (!project) fail('Proyek browser tidak ditemukan.');
    return project;
  }
  async function listProjects() {
    return (await readAll('projects')).sort(function (a, b) {
      return Number(b.updatedAt || b.createdAt) - Number(a.updatedAt || a.createdAt);
    });
  }
  async function listFiles(projectId) {
    return (await readAll('files')).filter(function (file) {
      return file.projectId === String(projectId);
    }).sort(function (a, b) {
      return a.path.localeCompare(b.path, 'id');
    });
  }
  async function listPendingProposals(projectId) {
    return (await readAll('proposals')).filter(function (proposal) {
      return proposal.status === 'pending' && (!projectId || proposal.projectId === String(projectId));
    }).sort(function (a, b) { return Number(b.createdAt) - Number(a.createdAt); });
  }
  function fileKey(projectId, path) { return String(projectId) + '::' + String(path); }
  function proposalSizeBytes(proposal) {
    var entries = Array.isArray(proposal && proposal.entries) ? proposal.entries : [];
    return entries.reduce(function (total, entry) {
      return total + textBytes(entry.path).byteLength +
        textBytes(entry.before || '').byteLength + textBytes(entry.after || '').byteLength;
    }, 0);
  }
  function validateProposalCapacity(existingProposals, incomingProposal) {
    var pending = (Array.isArray(existingProposals) ? existingProposals : []).filter(function (item) {
      return item && item.status === 'pending';
    });
    if (pending.length >= MAX_PENDING_PROPOSALS) {
      fail('Maksimal ' + MAX_PENDING_PROPOSALS + ' usulan aktif dapat menunggu persetujuan. Setujui atau batalkan usulan lama terlebih dahulu.');
    }
    var usedBytes = pending.reduce(function (total, item) {
      return total + proposalSizeBytes(item);
    }, 0);
    var incomingBytes = proposalSizeBytes(incomingProposal);
    if (usedBytes + incomingBytes > MAX_PENDING_PROPOSAL_BYTES) {
      fail('Total isi usulan aktif melebihi batas 8 MB. Setujui atau batalkan usulan lama terlebih dahulu.');
    }
    return { pendingCount: pending.length, pendingBytes: usedBytes, incomingBytes: incomingBytes };
  }
  function compactResolvedProposal(proposal) {
    var entries = Array.isArray(proposal && proposal.entries) ? proposal.entries : [];
    var compact = {
      id: String(proposal && proposal.id || ''),
      projectId: String(proposal && proposal.projectId || ''),
      createdAt: Number(proposal && proposal.createdAt) || 0,
      status: proposal && proposal.status === 'applied' ? 'applied' : 'cancelled',
      entryCount: entries.length,
      paths: entries.slice(0, MAX_PROPOSAL_FILES).map(function (entry) {
        return String(entry && entry.path || '').slice(0, 180);
      })
    };
    if (Number.isFinite(Number(proposal && proposal.appliedAt))) compact.appliedAt = Number(proposal.appliedAt);
    if (Number.isFinite(Number(proposal && proposal.cancelledAt))) compact.cancelledAt = Number(proposal.cancelledAt);
    return compact;
  }
  async function compactProposalHistory() {
    var all = await readAll('proposals');
    var resolved = all.filter(function (item) { return item && item.status !== 'pending'; })
      .sort(function (a, b) { return Number(b.createdAt || 0) - Number(a.createdAt || 0); });
    var keep = resolved.slice(0, MAX_RESOLVED_PROPOSALS);
    var remove = resolved.slice(MAX_RESOLVED_PROPOSALS);
    var compact = keep.filter(function (item) { return Array.isArray(item.entries); });
    if (!compact.length && !remove.length) return;
    await withTransaction(['proposals'], 'readwrite', function (tx) {
      var store = tx.objectStore('proposals');
      compact.forEach(function (item) { store.put(compactResolvedProposal(item)); });
      remove.forEach(function (item) { store.delete(item.id); });
    });
  }
  async function createProject(name) {
    var project = {
      id: makeId('project'),
      name: validateProjectName(name),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await withTransaction(['projects'], 'readwrite', function (tx) {
      tx.objectStore('projects').add(project);
    });
    state.activeProjectId = project.id;
    state.selectedPath = '';
    state.content = '';
    await refresh();
    setStatus('Proyek browser dibuat. File proyek tetap tersimpan di browser ini.', false);
    notify();
    return project;
  }
  async function createProposal(projectId, files) {
    await getProject(projectId);
    if (!Array.isArray(files) || !files.length || files.length > MAX_PROPOSAL_FILES) {
      fail('Setiap usulan harus berisi 1–10 file.');
    }
    var current = await listFiles(projectId);
    var currentMap = new Map(current.map(function (file) { return [file.path, file]; }));
    var seen = new Set();
    var entries = [];
    for (var i = 0; i < files.length; i += 1) {
      var path = validatePath(files[i] && files[i].path);
      var content = validateContent(files[i] && files[i].content);
      if (seen.has(path)) fail('Path ganda dalam satu usulan: ' + path);
      seen.add(path);
      var existing = currentMap.get(path);
      entries.push({
        path: path,
        action: existing ? 'update' : 'create',
        before: existing ? existing.content : '',
        after: content
      });
    }
    var pathsAfter = new Map(currentMap);
    entries.forEach(function (entry) {
      pathsAfter.set(entry.path, { path: entry.path, content: entry.after });
    });
    if (pathsAfter.size > MAX_FILES) fail('Satu proyek dibatasi maksimal 60 file.');
    var total = 0;
    pathsAfter.forEach(function (file) { total += textBytes(file.content).byteLength; });
    if (total > MAX_PROJECT_BYTES) fail('Ukuran seluruh proyek dibatasi 2 MB.');
    var proposal = {
      id: makeId('proposal'),
      projectId: String(projectId),
      createdAt: Date.now(),
      status: 'pending',
      entries: entries
    };
    await withTransaction(['proposals'], 'readwrite', function (tx) {
      var store = tx.objectStore('proposals');
      var request = store.getAll();
      request.onsuccess = function () {
        try {
          validateProposalCapacity(request.result || [], proposal);
          store.add(proposal);
        } catch (error) {
          tx.__nexusError = error;
          tx.abort();
        }
      };
    });
    await refresh();
    setStatus(entries.length + ' file siap ditinjau. Belum ada file yang diubah.', false);
    notify();
    return proposal;
  }
  function buildProposalApplyPlan(proposal, project, currentFiles, now) {
    if (!proposal || proposal.status !== 'pending') fail('Usulan tidak ditemukan atau sudah diproses.');
    if (!project || project.id !== proposal.projectId) fail('Proyek untuk usulan tidak ditemukan.');
    if (!Array.isArray(proposal.entries) || !proposal.entries.length || proposal.entries.length > MAX_PROPOSAL_FILES) {
      fail('Isi usulan tidak valid. Buat usulan baru.');
    }
    var current = (Array.isArray(currentFiles) ? currentFiles : []).filter(function (file) {
      return file && file.projectId === proposal.projectId;
    });
    var currentMap = new Map(current.map(function (file) { return [file.path, file]; }));
    var seen = new Set();
    proposal.entries.forEach(function (entry) {
      var path = validatePath(entry && entry.path);
      var content = validateContent(entry && entry.after);
      if (seen.has(path)) fail('Path ganda dalam usulan: ' + path);
      seen.add(path);
      var existing = currentMap.get(path);
      if (entry.action === 'create' && existing) {
        fail('File ' + path + ' sudah dibuat di tab lain. Muat ulang dan buat usulan baru.');
      }
      if (entry.action === 'update' && (!existing || existing.content !== entry.before)) {
        fail('File ' + path + ' berubah sejak usulan dibuat. Muat ulang dan buat usulan baru.');
      }
      if (entry.action !== 'create' && entry.action !== 'update') fail('Jenis perubahan file pada usulan tidak valid.');
      currentMap.set(path, { path: path, content: content });
    });
    if (currentMap.size > MAX_FILES) fail('Batas 60 file per proyek terlampaui.');
    var total = 0;
    currentMap.forEach(function (file) { total += textBytes(file.content).byteLength; });
    if (total > MAX_PROJECT_BYTES) fail('Batas 2 MB per proyek terlampaui.');
    var appliedAt = Number(now) || Date.now();
    var appliedProposal = Object.assign({}, proposal, { status: 'applied', appliedAt: appliedAt });
    return {
      project: Object.assign({}, project, { updatedAt: appliedAt }),
      files: proposal.entries.map(function (entry) {
        return {
          id: fileKey(proposal.projectId, entry.path),
          projectId: proposal.projectId,
          path: entry.path,
          content: entry.after,
          size: textBytes(entry.after).byteLength,
          updatedAt: appliedAt
        };
      }),
      proposal: compactResolvedProposal(appliedProposal),
      result: {
        projectId: proposal.projectId,
        files: proposal.entries.map(function (entry) { return entry.path; })
      }
    };
  }
  function abortIndexedDbTransaction(tx, error) {
    tx.__nexusError = error instanceof Error ? error : new Error(String(error || 'Transaksi penyimpanan gagal.'));
    try { tx.abort(); } catch (ignored) { throw tx.__nexusError; }
  }
  function applyProposalInTransaction(tx, proposalId, now, setValue) {
    var proposals = tx.objectStore('proposals');
    var proposalRequest = proposals.get(String(proposalId));
    proposalRequest.onsuccess = function () {
      var proposal = proposalRequest.result || null;
      if (!proposal || proposal.status !== 'pending') {
        abortIndexedDbTransaction(tx, new Error('Usulan tidak ditemukan atau sudah diproses.'));
        return;
      }
      var projectReady = false;
      var filesReady = false;
      var project = null;
      var files = [];
      var projectRequest = tx.objectStore('projects').get(String(proposal.projectId));
      var filesRequest = tx.objectStore('files').getAll();
      function commitWhenReady() {
        if (!projectReady || !filesReady || tx.__nexusError) return;
        try {
          var plan = buildProposalApplyPlan(proposal, project, files, now);
          var fileStore = tx.objectStore('files');
          plan.files.forEach(function (file) { fileStore.put(file); });
          tx.objectStore('projects').put(plan.project);
          proposals.put(plan.proposal);
          setValue(plan.result);
        } catch (error) {
          abortIndexedDbTransaction(tx, error);
        }
      }
      projectRequest.onsuccess = function () {
        project = projectRequest.result || null;
        projectReady = true;
        commitWhenReady();
      };
      filesRequest.onsuccess = function () {
        files = filesRequest.result || [];
        filesReady = true;
        commitWhenReady();
      };
    };
  }
  function cancelProposalInTransaction(tx, proposalId, now, setValue) {
    var proposals = tx.objectStore('proposals');
    var request = proposals.get(String(proposalId));
    request.onsuccess = function () {
      var proposal = request.result || null;
      if (!proposal || proposal.status !== 'pending') {
        abortIndexedDbTransaction(tx, new Error('Usulan tidak ditemukan atau sudah diproses.'));
        return;
      }
      proposal.status = 'cancelled';
      proposal.cancelledAt = Number(now) || Date.now();
      proposals.put(compactResolvedProposal(proposal));
      setValue({ proposalId: proposal.id, status: 'cancelled' });
    };
  }
  async function applyProposal(proposalId) {
    var result = await withTransaction(['files', 'projects', 'proposals'], 'readwrite', function (tx, setValue) {
      applyProposalInTransaction(tx, proposalId, Date.now(), setValue);
    });
    await refresh();
    setStatus(result.files.length + ' file berhasil disimpan setelah persetujuan.', false);
    notify();
    return result;
  }
  async function cancelProposal(proposalId) {
    await withTransaction(['proposals'], 'readwrite', function (tx, setValue) {
      cancelProposalInTransaction(tx, proposalId, Date.now(), setValue);
    });
    await refresh();
    setStatus('Usulan dibatalkan. File proyek tidak berubah.', false);
    notify();
  }
  async function refresh() {
    state.loading = true;
    try {
      await compactProposalHistory().catch(function () {});
      state.projects = await listProjects();
      if (!state.projects.some(function (project) { return project.id === state.activeProjectId; })) {
        state.activeProjectId = state.projects[0] ? state.projects[0].id : '';
      }
      state.files = state.activeProjectId ? await listFiles(state.activeProjectId) : [];
      state.proposals = await listPendingProposals(state.activeProjectId);
      if (state.selectedPath) {
        var selected = state.files.find(function (file) { return file.path === state.selectedPath; });
        if (selected) state.content = selected.content;
        else { state.selectedPath = ''; state.content = ''; }
      }
      state.ready = true;
      state.loading = false;
      notify();
      return state;
    } catch (error) {
      state.ready = false;
      state.loading = false;
      setStatus(error && error.message || 'Workspace browser tidak dapat dibuka.', true);
      notify();
      throw error;
    }
  }
  function activeProject() {
    return state.projects.find(function (project) { return project.id === state.activeProjectId; }) || null;
  }
  function selectedFile() {
    return state.files.find(function (file) { return file.path === state.selectedPath; }) || null;
  }
  function previewDocument(html, css) {
    var source = String(html || '').trim();
    var safeCss = String(css || '').slice(0, MAX_FILE_BYTES);
    var policy = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; font-src data:; script-src \'none\'; connect-src \'none\'; media-src \'none\'; object-src \'none\'; frame-src \'none\'; form-action \'none\'; base-uri \'none\'">';
    var style = '<style>' + safeCss + '</style>';
    if (!source) source = '<!doctype html><html><head><meta charset="utf-8"><title>Pratinjau NEXUS</title></head><body><main><h1>Pratinjau proyek</h1><p>Buat file index.html untuk melihat halaman.</p></main></body></html>';
    if (/<head(?:\s[^>]*)?>/i.test(source)) {
      source = source.replace(/<head(?:\s[^>]*)?>/i, function (head) { return head + policy + style; });
    } else {
      source = '<!doctype html><html><head><meta charset="utf-8">' + policy + style + '</head><body>' + source + '</body></html>';
    }
    return source.slice(0, MAX_FILE_BYTES * 2);
  }
  function makePreview() {
    var htmlFile = state.files.find(function (file) { return file.path.toLowerCase() === 'index.html'; }) ||
      state.files.find(function (file) { return /\.html?$/i.test(file.path); });
    var css = state.files.filter(function (file) { return /\.css$/i.test(file.path); })
      .map(function (file) { return file.content; }).join('\n').slice(0, MAX_FILE_BYTES);
    state.previewSource = previewDocument(htmlFile ? htmlFile.content : '', css);
    notify();
  }
  function crc32(bytes) {
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (var bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function write16(view, offset, value) { view.setUint16(offset, value, true); }
  function write32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }
  function createZip(fileEntries) {
    if (!Array.isArray(fileEntries) || fileEntries.length > MAX_FILES) fail('Arsip dibatasi maksimal 60 file.');
    var locals = [];
    var centrals = [];
    var offset = 0;
    var totalSize = 0;
    fileEntries.forEach(function (file) {
      var path = validatePath(file.path);
      var name = textBytes(path);
      var data = textBytes(validateContent(file.content));
      totalSize += data.byteLength;
      if (totalSize > MAX_PROJECT_BYTES) fail('Arsip proyek dibatasi 2 MB.');
      var crc = crc32(data);
      var local = new Uint8Array(30 + name.length + data.length);
      var lv = new DataView(local.buffer);
      write32(lv, 0, 0x04034b50);
      write16(lv, 4, 20);
      write16(lv, 6, 0x0800);
      write16(lv, 8, 0);
      write16(lv, 10, 0);
      write16(lv, 12, 0x0021);
      write32(lv, 14, crc);
      write32(lv, 18, data.length);
      write32(lv, 22, data.length);
      write16(lv, 26, name.length);
      write16(lv, 28, 0);
      local.set(name, 30);
      local.set(data, 30 + name.length);
      locals.push(local);
      var central = new Uint8Array(46 + name.length);
      var cv = new DataView(central.buffer);
      write32(cv, 0, 0x02014b50);
      write16(cv, 4, 20);
      write16(cv, 6, 20);
      write16(cv, 8, 0x0800);
      write16(cv, 10, 0);
      write16(cv, 12, 0);
      write16(cv, 14, 0x0021);
      write32(cv, 16, crc);
      write32(cv, 20, data.length);
      write32(cv, 24, data.length);
      write16(cv, 28, name.length);
      write16(cv, 30, 0);
      write16(cv, 32, 0);
      write16(cv, 34, 0);
      write16(cv, 36, 0);
      write32(cv, 38, 0);
      write32(cv, 42, offset);
      central.set(name, 46);
      centrals.push(central);
      offset += local.length;
    });
    var centralSize = centrals.reduce(function (sum, item) { return sum + item.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    write32(ev, 0, 0x06054b50);
    write16(ev, 4, 0);
    write16(ev, 6, 0);
    write16(ev, 8, fileEntries.length);
    write16(ev, 10, fileEntries.length);
    write32(ev, 12, centralSize);
    write32(ev, 16, offset);
    write16(ev, 20, 0);
    return new Blob(locals.concat(centrals, [end]), { type: 'application/zip' });
  }
  async function exportProject(projectId) {
    var project = await getProject(projectId);
    var files = await listFiles(projectId);
    if (!files.length) fail('Belum ada file untuk diekspor.');
    var blob = createZip(files);
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = (project.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'nexus-project') + '.zip';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    root.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    setStatus('Arsip ZIP proyek berhasil dibuat.', false);
    notify();
    return { fileCount: files.length, size: blob.size };
  }
  function projectOptions() {
    if (!state.projects.length) return '<p class="mu">Belum ada proyek browser. Buat proyek pertama di bawah.</p>';
    return '<div class="browser-project-list">' + state.projects.map(function (project) {
      return '<button type="button" class="' + (project.id === state.activeProjectId ? 'browser-project active' : 'browser-project') +
        '" data-a="browser-ws-project" data-id="' + escapeHtml(project.id) + '"><b>' + escapeHtml(project.name) +
        '</b><small>' + escapeHtml(new Date(project.updatedAt || project.createdAt).toLocaleString('id-ID')) + '</small></button>';
    }).join('') + '</div>';
  }
  function fileListView() {
    if (!state.files.length) return '<p class="mu">Proyek ini belum memiliki file. Buat file pertama, misalnya index.html.</p>';
    return '<div class="browser-file-list">' + state.files.map(function (file) {
      return '<button type="button" class="' + (file.path === state.selectedPath ? 'browser-file active' : 'browser-file') +
        '" data-a="browser-ws-file" data-path="' + escapeHtml(file.path) + '"><span>▣ ' + escapeHtml(file.path) +
        '</span><small>' + (file.size / 1024).toFixed(1) + ' KB</small></button>';
    }).join('') + '</div>';
  }
  function proposalView() {
    if (!state.proposals.length) return '<p class="mu">Tidak ada usulan yang menunggu persetujuan.</p>';
    return state.proposals.map(function (proposal) {
      return '<article class="browser-proposal"><div class="row" style="justify-content:space-between"><b>' +
        proposal.entries.length + ' file · ' + escapeHtml(new Date(proposal.createdAt).toLocaleString('id-ID')) +
        '</b><span class="chip">MENUNGGU</span></div>' +
        proposal.entries.map(function (entry) {
          return '<details><summary>' + escapeHtml(entry.action === 'create' ? 'File baru: ' : 'Perubahan: ') +
            escapeHtml(entry.path) + '</summary><div class="g g2" style="margin-top:8px"><div><small>Sebelum</small><pre>' +
            escapeHtml(entry.before || '(belum ada)') + '</pre></div><div><small>Sesudah</small><pre>' +
            escapeHtml(entry.after) + '</pre></div></div></details>';
        }).join('') +
        '<div class="row" style="margin-top:10px"><button type="button" data-a="browser-ws-apply" data-id="' +
        escapeHtml(proposal.id) + '">Setujui seluruh perubahan</button><button type="button" class="sec" data-a="browser-ws-cancel" data-id="' +
        escapeHtml(proposal.id) + '">Batalkan</button></div></article>';
    }).join('');
  }
  function editorView() {
    if (!state.selectedPath) return '<p class="mu">Pilih file pada daftar untuk melihat dan mengedit isinya.</p>';
    return '<form data-f="browser-ws-edit" class="browser-editor"><label for="browser-ws-content">Isi ' +
      escapeHtml(state.selectedPath) + '</label><textarea id="browser-ws-content" name="content" rows="16" maxlength="' +
      MAX_FILE_BYTES + '" spellcheck="false" required>' + escapeHtml(state.content) +
      '</textarea><div class="row"><button type="submit">Ajukan perubahan file</button><span class="mu">Belum tersimpan sampai disetujui.</span></div></form>';
  }
  function view() {
    var project = activeProject();
    var preview = state.previewSource || previewDocument('', '');
    return '<h1>Browser Project Workspace</h1><p class="sub">Workspace proyek web yang bekerja langsung di browser. Tidak memerlukan Termux atau server lokal.</p>' +
      (state.loading ? '<section class="c"><p class="mu">Membuka penyimpanan browser…</p></section>' : '') +
      (!state.ready ? '<section class="c"><h2>Penyimpanan belum tersedia</h2><p class="mu">' +
        escapeHtml(state.status || 'Browser belum dapat membuka IndexedDB. Coba muat ulang menggunakan browser modern.') + '</p><button type="button" data-a="browser-ws-refresh">Coba lagi</button></section>' : '') +
      (state.ready ? '<section class="c"><div class="row" style="justify-content:space-between"><h2>Proyek</h2><span class="chip">INDEXEDDB · LOKAL</span></div>' +
        projectOptions() + '<form data-f="browser-ws-project-create" class="row" style="margin-top:12px"><input name="name" maxlength="80" placeholder="Nama proyek baru" required><button type="submit">+ Buat proyek</button></form></section>' +
        (project ? '<section class="c" style="margin-top:12px"><div class="row" style="justify-content:space-between"><div><h2>' +
          escapeHtml(project.name) + '</h2><p class="mu">' + state.files.length + ' file · Maks 60 file / 2 MB</p></div><button type="button" class="sec" data-a="browser-ws-export">Ekspor ZIP</button></div>' +
          '<div class="browser-workspace-grid"><section><h3>Daftar file</h3>' + fileListView() +
          '<form data-f="browser-ws-create-file" style="margin-top:14px"><label>Path file baru</label><input name="path" maxlength="180" placeholder="index.html atau src/style.css" required><label>Konten file</label><textarea name="content" rows="7" maxlength="' +
          MAX_FILE_BYTES + '" spellcheck="false" required></textarea><button type="submit">Buat usulan file</button></form></section>' +
          '<section><h3>Editor file</h3>' + editorView() + '</section></div></section>' +
          '<section class="c" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h2>Usulan Agent & editor</h2><span class="chip">' +
          state.proposals.length + ' MENUNGGU</span></div><p class="mu">Tinjau semua file sebelum menyetujui. Penerapan satu usulan dilakukan dalam satu transaksi penyimpanan.</p>' +
          '<p class="mu">Antrean dibatasi maksimal 8 usulan aktif dan total 8 MB. Riwayat 12 usulan selesai terbaru disimpan tanpa isi file.</p>' + proposalView() + '</section>' +
          '<section class="c" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h2>Pratinjau HTML</h2><button type="button" class="sec" data-a="browser-ws-preview">Perbarui pratinjau</button></div>' +
          '<p class="mu">Pratinjau hanya merender HTML dan CSS. JavaScript proyek sengaja tidak dijalankan di iframe pratinjau.</p>' +
          '<iframe class="browser-preview" title="Pratinjau proyek web" sandbox="" referrerpolicy="no-referrer" srcdoc="' +
          escapeHtml(preview) + '"></iframe></section>' : '') : '') +
      (state.status ? '<p class="' + (state.statusError ? 'err' : 'mu') + '" role="status">' + escapeHtml(state.status) + '</p>' : '') +
      '<section class="c" style="margin-top:12px"><h2>Batas keamanan dan penyimpanan</h2><p class="mu">File disimpan hanya pada IndexedDB browser di alamat NEXUS ini, bukan di folder Android dan bukan tersinkron otomatis. File rahasia, file tersembunyi, path traversal, dan binary diblokir. Perubahan yang dibuat Agent selalu menunggu persetujuan. Tidak ada eksekusi terminal atau kode aplikasi.</p></section>';
  }
  async function handleAction(action, button) {
    if (action === 'browser-ws-refresh') return refresh();
    if (action === 'browser-ws-project') {
      state.activeProjectId = button.getAttribute('data-id') || '';
      state.selectedPath = '';
      state.content = '';
      state.previewSource = '';
      await refresh();
      setStatus('Proyek dipilih.', false);
      notify();
      return;
    }
    if (action === 'browser-ws-file') {
      var path = validatePath(button.getAttribute('data-path') || '');
      var file = state.files.find(function (item) { return item.path === path; });
      if (!file) fail('File tidak ditemukan.');
      state.selectedPath = path;
      state.content = file.content;
      setStatus('File dibuka: ' + path, false);
      notify();
      return;
    }
    if (action === 'browser-ws-apply') {
      var proposalId = button.getAttribute('data-id');
      var proposal = state.proposals.find(function (item) { return item.id === proposalId; });
      if (!proposal) fail('Usulan tidak ditemukan.');
      var paths = proposal.entries.map(function (entry) { return entry.path; }).join(', ');
      if (!root.confirm('Setujui dan simpan ' + proposal.entries.length + ' file berikut?\\n' + paths)) return;
      await applyProposal(proposalId);
      return;
    }
    if (action === 'browser-ws-cancel') {
      var cancelId = button.getAttribute('data-id');
      if (!root.confirm('Batalkan usulan ini? File proyek tidak akan berubah.')) return;
      await cancelProposal(cancelId);
      return;
    }
    if (action === 'browser-ws-export') {
      if (!state.activeProjectId) fail('Pilih proyek terlebih dahulu.');
      return exportProject(state.activeProjectId);
    }
    if (action === 'browser-ws-preview') {
      makePreview();
      setStatus('Pratinjau HTML/CSS diperbarui. JavaScript tidak dijalankan.', false);
      notify();
    }
  }
  async function handleSubmit(form) {
    var data = new FormData(form);
    if (form.dataset.f === 'browser-ws-project-create') {
      await createProject(String(data.get('name') || ''));
      return;
    }
    if (form.dataset.f === 'browser-ws-create-file') {
      if (!state.activeProjectId) fail('Buat atau pilih proyek terlebih dahulu.');
      await createProposal(state.activeProjectId, [{
        path: String(data.get('path') || ''),
        content: String(data.get('content') || '')
      }]);
      return;
    }
    if (form.dataset.f === 'browser-ws-edit') {
      if (!state.activeProjectId || !state.selectedPath) fail('Pilih file yang akan diperbarui.');
      await createProposal(state.activeProjectId, [{
        path: state.selectedPath,
        content: String(data.get('content') || '')
      }]);
    }
  }
  async function runTool(name, args) {
    args = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    if (!state.ready) await refresh();
    if (name === 'browser_project_list') {
      return { projects: state.projects.map(function (project) { return { id: project.id, name: project.name, fileCount: state.activeProjectId === project.id ? state.files.length : undefined }; }) };
    }
    if (name === 'browser_project_create') {
      var created = await createProject(args.name);
      return { project_id: created.id, name: created.name, created: true };
    }
    var projectId = String(args.project_id || state.activeProjectId || '');
    if (!projectId) fail('Buat proyek di Browser Project Workspace atau sertakan project_id.');
    await getProject(projectId);
    if (name === 'browser_workspace_list') {
      var files = await listFiles(projectId);
      return { project_id: projectId, files: files.slice(0, MAX_FILES).map(function (file) {
        return { path: file.path, size_bytes: file.size, updated_at: file.updatedAt };
      }) };
    }
    if (name === 'browser_workspace_read') {
      var target = validatePath(args.path || '');
      var found = (await listFiles(projectId)).find(function (file) { return file.path === target; });
      if (!found) fail('File tidak ditemukan: ' + target);
      return { project_id: projectId, path: target, content: found.content.slice(0, 3600), truncated: found.content.length > 3600 };
    }
    if (name === 'browser_workspace_propose_write') {
      var entries = Array.isArray(args.files) ? args.files :
        (args.path && typeof args.content === 'string' ? [{ path: args.path, content: args.content }] : []);
      var proposal = await createProposal(projectId, entries);
      return {
        proposal_created: true,
        approval_required: true,
        browser_workspace: true,
        proposal_id: proposal.id,
        project_id: projectId,
        project_name: (await getProject(projectId)).name,
        files: proposal.entries.map(function (entry) { return { path: entry.path, action: entry.action }; })
      };
    }
    fail('Alat browser workspace tidak dikenal: ' + name);
  }

  var core = Object.freeze({
    validatePath: validatePath,
    validateContent: validateContent,
    previewDocument: previewDocument,
    createZip: createZip,
    crc32: crc32,
    proposalSizeBytes: proposalSizeBytes,
    validateProposalCapacity: validateProposalCapacity,
    compactResolvedProposal: compactResolvedProposal,
    buildProposalApplyPlan: buildProposalApplyPlan,
    applyProposalInTransaction: applyProposalInTransaction,
    cancelProposalInTransaction: cancelProposalInTransaction,
    limits: Object.freeze({
      maxFiles: MAX_FILES,
      maxFileBytes: MAX_FILE_BYTES,
      maxProjectBytes: MAX_PROJECT_BYTES,
      maxProposalFiles: MAX_PROPOSAL_FILES,
      maxPendingProposals: MAX_PENDING_PROPOSALS,
      maxPendingProposalBytes: MAX_PENDING_PROPOSAL_BYTES,
      maxResolvedProposalHistory: MAX_RESOLVED_PROPOSALS
    })
  });
  root.NexusBrowserWorkspaceCore = core;

  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (event) {
      var button = event.target && event.target.closest ? event.target.closest('[data-a^="browser-ws-"]') : null;
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      Promise.resolve(handleAction(button.getAttribute('data-a'), button)).catch(function (error) {
        setStatus(error && error.message || 'Operasi browser workspace gagal.', true);
        notify();
      });
    }, true);
    document.addEventListener('submit', function (event) {
      var form = event.target;
      if (!form || !form.dataset || !/^browser-ws-/.test(form.dataset.f || '')) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      Promise.resolve(handleSubmit(form)).catch(function (error) {
        setStatus(error && error.message || 'Form workspace gagal diproses.', true);
        notify();
      });
    }, true);
    refresh().catch(function () {});
  }

  root.NexusBrowserWorkspace = Object.freeze({
    view: view,
    refresh: refresh,
    runTool: runTool,
    exportProject: exportProject
  });
})(typeof window !== 'undefined' ? window : globalThis);
