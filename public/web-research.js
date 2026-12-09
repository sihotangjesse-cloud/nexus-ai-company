(function (root) {
  'use strict';

  var STORAGE_KEY = 'nexus_web_research_v1';
  var MAX_QUERY = 180;
  var MAX_RESULTS = 12;
  var MAX_SAVED = 40;
  var MAX_PAGE_CHARS = 12000;
  var state = {
    query: '',
    scope: 'all',
    busy: false,
    results: [],
    saved: loadSaved(),
    reading: null,
    status: 'Cari topik, lalu buka sumber untuk membaca dan menyimpannya.',
    statusError: false,
    warnings: []
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
    });
  }
  function notify() {
    if (typeof root.dispatchEvent === 'function' && typeof root.Event === 'function') {
      root.dispatchEvent(new root.Event('nexus-web-research-updated'));
    }
  }
  function setStatus(message, isError) {
    state.status = String(message || '');
    state.statusError = !!isError;
    notify();
  }
  function stripMarkup(value) {
    return String(value || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function validateQuery(value) {
    var query = String(value || '').trim().replace(/\s+/g, ' ');
    if (query.length < 2 || query.length > MAX_QUERY) {
      throw new Error('Topik riset harus berisi 2–180 karakter.');
    }
    return query;
  }
  function validatePublicUrl(value) {
    var parsed;
    try { parsed = new URL(String(value || '').trim()); }
    catch (error) { throw new Error('URL sumber tidak valid.'); }
    var host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Hanya URL HTTP/HTTPS publik yang dapat dibaca.');
    }
    if (parsed.username || parsed.password) throw new Error('URL yang berisi nama pengguna atau sandi ditolak.');
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
      throw new Error('Alamat lokal atau privat tidak dapat dibaca.');
    }
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.indexOf(':') >= 0) {
      throw new Error('Alamat IP langsung ditolak; gunakan domain publik.');
    }
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
      throw new Error('Port khusus tidak didukung.');
    }
    parsed.hash = '';
    return parsed.href;
  }
  function timeoutSignal(milliseconds) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, milliseconds) : null;
    return { signal: controller ? controller.signal : undefined, clear: function () { if (timer) clearTimeout(timer); } };
  }
  async function fetchJson(url, provider) {
    var timeout = timeoutSignal(18000);
    try {
      var response = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' },
        signal: timeout.signal
      });
      if (!response.ok) {
        if (response.status === 429) throw new Error(provider + ': batas permintaan tercapai. Tunggu sebentar lalu coba lagi.');
        throw new Error(provider + ': HTTP ' + response.status + '.');
      }
      return await response.json();
    } catch (error) {
      if (error && error.name === 'AbortError') throw new Error(provider + ': waktu tunggu habis.');
      if (error instanceof TypeError) throw new Error(provider + ': koneksi/CORS tidak tersedia.');
      throw error;
    } finally {
      timeout.clear();
    }
  }
  function safeResultUrl(value) {
    try { return validatePublicUrl(value); }
    catch (error) { return ''; }
  }
  function yearFromDateParts(value) {
    try {
      var parts = value['date-parts'][0];
      return parts && parts[0] ? String(parts[0]) : '';
    } catch (error) { return ''; }
  }
  function abstractFromInvertedIndex(index) {
    if (!index || typeof index !== 'object') return '';
    var words = [];
    Object.keys(index).forEach(function (word) {
      (Array.isArray(index[word]) ? index[word] : []).forEach(function (position) {
        if (Number.isInteger(position) && position >= 0 && position < 3000) words[position] = word;
      });
    });
    return words.filter(Boolean).join(' ');
  }
  function mapGdelt(data) {
    return (data && Array.isArray(data.articles) ? data.articles : []).map(function (item) {
      var url = safeResultUrl(item.url);
      if (!url || !item.title) return null;
      return {
        source: 'Berita · GDELT',
        kind: 'news',
        title: stripMarkup(item.title).slice(0, 240),
        url: url,
        domain: String(item.domain || '').slice(0, 140),
        date: String(item.seendate || '').slice(0, 32),
        snippet: 'Artikel berita yang terdeteksi GDELT. Buka sumber asli untuk memeriksa isi dan tanggal publikasi.',
        language: String(item.language || ''),
        sourceCountry: String(item.sourcecountry || '')
      };
    }).filter(Boolean);
  }
  function mapWikipedia(data, language) {
    var rows = data && data.query && Array.isArray(data.query.search) ? data.query.search : [];
    return rows.map(function (item) {
      var pageId = Number(item.pageid);
      if (!Number.isInteger(pageId) || pageId <= 0) return null;
      return {
        source: 'Ensiklopedia · Wikipedia ' + language.toUpperCase(),
        kind: 'knowledge',
        title: stripMarkup(item.title).slice(0, 240),
        url: 'https://' + language + '.wikipedia.org/?curid=' + pageId,
        domain: language + '.wikipedia.org',
        date: '',
        snippet: stripMarkup(item.snippet).slice(0, 440)
      };
    }).filter(Boolean);
  }
  function mapOpenAlex(data) {
    return (data && Array.isArray(data.results) ? data.results : []).map(function (item) {
      var doi = String(item.doi || '').trim();
      var primary = item.primary_location && item.primary_location.landing_page_url;
      var url = safeResultUrl(doi || primary || item.id);
      if (!url || !item.title) return null;
      var authors = (item.authorships || []).slice(0, 3).map(function (entry) {
        return entry && entry.author && entry.author.display_name || '';
      }).filter(Boolean);
      return {
        source: 'Publikasi ilmiah · OpenAlex',
        kind: 'academic',
        title: stripMarkup(item.title).slice(0, 240),
        url: url,
        domain: 'openalex.org',
        date: item.publication_year ? String(item.publication_year) : '',
        snippet: 'Penulis: ' + (authors.join(', ') || 'tidak dicantumkan') +
          '. Sitasi terdata: ' + String(item.cited_by_count || 0) + '.',
        doi: doi
      };
    }).filter(Boolean);
  }
  function mapCrossref(data) {
    var items = data && data.message && Array.isArray(data.message.items) ? data.message.items : [];
    return items.map(function (item) {
      var doi = String(item.DOI || '').trim();
      var url = safeResultUrl(item.URL || (doi ? 'https://doi.org/' + doi : ''));
      var title = Array.isArray(item.title) ? item.title[0] : item.title;
      if (!url || !title) return null;
      var authorNames = (item.author || []).slice(0, 3).map(function (person) {
        return [person.given, person.family].filter(Boolean).join(' ');
      }).filter(Boolean);
      var abstract = stripMarkup(item.abstract || '').slice(0, 360);
      return {
        source: 'Metadata jurnal · Crossref',
        kind: 'academic',
        title: stripMarkup(title).slice(0, 240),
        url: url,
        domain: 'crossref.org',
        date: yearFromDateParts(item.published || item['published-online'] || item.created || {}),
        snippet: 'Penulis: ' + (authorNames.join(', ') || 'tidak dicantumkan') +
          (abstract ? '. Abstrak: ' + abstract : ''),
        doi: doi
      };
    }).filter(Boolean);
  }
  function dedupeResults(rows) {
    var seen = Object.create(null);
    return rows.filter(function (item) {
      var key = (item.doi || item.url || item.title).toLowerCase();
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    }).slice(0, MAX_RESULTS);
  }
  async function searchNews(query) {
    var url = 'https://api.gdeltproject.org/api/v2/doc/doc?' +
      'query=' + encodeURIComponent(query) +
      '&mode=artlist&format=json&maxrecords=6&sort=DateDesc&timespan=3months';
    return mapGdelt(await fetchJson(url, 'GDELT'));
  }
  async function searchWikipedia(query, language) {
    var url = 'https://' + language + '.wikipedia.org/w/api.php?' +
      'action=query&list=search&srsearch=' + encodeURIComponent(query) +
      '&srnamespace=0&srlimit=4&format=json&formatversion=2&origin=*';
    return mapWikipedia(await fetchJson(url, 'Wikipedia ' + language.toUpperCase()), language);
  }
  async function searchOpenAlex(query) {
    var url = 'https://api.openalex.org/works?search=' + encodeURIComponent(query) +
      '&per-page=4&select=id,doi,title,publication_year,authorships,primary_location,cited_by_count';
    return mapOpenAlex(await fetchJson(url, 'OpenAlex'));
  }
  async function searchCrossref(query) {
    var url = 'https://api.crossref.org/works?query.bibliographic=' + encodeURIComponent(query) +
      '&rows=4&select=DOI,title,author,published,published-online,created,URL,abstract';
    return mapCrossref(await fetchJson(url, 'Crossref'));
  }
  async function performSearch(value, scope) {
    var query = validateQuery(value);
    var selected = ['all', 'news', 'knowledge', 'academic'].indexOf(scope) >= 0 ? scope : 'all';
    var jobs = [];
    if (selected === 'all' || selected === 'news') {
      jobs.push({ name: 'Berita GDELT', run: function () { return searchNews(query); } });
    }
    if (selected === 'all' || selected === 'knowledge') {
      jobs.push({ name: 'Wikipedia ID', run: function () { return searchWikipedia(query, 'id'); } });
      jobs.push({ name: 'Wikipedia EN', run: function () { return searchWikipedia(query, 'en'); } });
    }
    if (selected === 'all' || selected === 'academic') {
      jobs.push({ name: 'OpenAlex', run: function () { return searchOpenAlex(query); } });
      jobs.push({ name: 'Crossref', run: function () { return searchCrossref(query); } });
    }
    var settled = await Promise.allSettled(jobs.map(function (job) { return job.run(); }));
    var results = [];
    var warnings = [];
    settled.forEach(function (entry, index) {
      if (entry.status === 'fulfilled') results = results.concat(entry.value);
      else warnings.push(jobs[index].name + ': ' + String(entry.reason && entry.reason.message || entry.reason));
    });
    results = dedupeResults(results);
    if (!results.length) {
      throw new Error(warnings.length ? warnings.join(' ') : 'Tidak ada hasil yang cocok dari sumber yang dipilih.');
    }
    return { query: query, scope: selected, results: results, warnings: warnings };
  }
  function readManualText(args) {
    args = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    var target = validatePublicUrl(args.url);
    var rawText = String(args.content || '').replace(/\r\n?/g, '\n');
    var content = rawText.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!content) throw new Error('Tempel teks artikel terlebih dahulu. Teks tidak dikirim ke layanan eksternal.');
    var title = stripMarkup(String(args.title || '').trim()).slice(0, 240);
    return {
      title: title || new URL(target).hostname,
      url: target,
      content: content.slice(0, MAX_PAGE_CHARS),
      truncated: content.length > MAX_PAGE_CHARS,
      provider: 'Teks lokal · tanpa permintaan Jina',
      source: 'Teks yang ditempel pengguna',
      fetched_at: new Date().toISOString()
    };
  }
  async function readManualFromForm(form) {
    var data = new FormData(form);
    try {
      state.reading = readManualText({ url: data.get('url'), title: data.get('title'), content: data.get('content') });
      state.reading.source = 'Teks yang ditempel pengguna';
      state.reading.date = '';
      setStatus('Teks diproses secara lokal. Tidak ada permintaan ke Jina Reader.', false);
    } catch (error) {
      setStatus(String(error && error.message || error), true);
    }
    notify();
  }
  async function readPublicPage(value) {
    var target = validatePublicUrl(value);
    var readerUrl = 'https://r.jina.ai/' + target;
    var timeout = timeoutSignal(28000);
    try {
      var response = await fetch(readerUrl, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' },
        signal: timeout.signal
      });
      if (!response.ok) {
        if (response.status === 429) throw new Error('Pembaca sumber sedang mencapai batas gratis. Coba lagi nanti.');
        throw new Error('Pembaca sumber gagal: HTTP ' + response.status + '.');
      }
      var raw = await response.text();
      var payload = null;
      try { payload = JSON.parse(raw); } catch (error) {}
      var data = payload && payload.data && typeof payload.data === 'object' ? payload.data : payload;
      var content = data && typeof data.content === 'string' ? data.content : raw;
      var title = data && typeof data.title === 'string' ? data.title : target;
      if (!String(content).trim()) throw new Error('Halaman tidak mengembalikan konten teks yang dapat dibaca.');
      return {
        title: stripMarkup(title).slice(0, 240) || target,
        url: target,
        content: String(content).slice(0, MAX_PAGE_CHARS),
        truncated: String(content).length > MAX_PAGE_CHARS,
        provider: 'Jina Reader',
        fetched_at: new Date().toISOString()
      };
    } catch (error) {
      if (error && error.name === 'AbortError') throw new Error('Pembacaan sumber melewati batas waktu.');
      if (error instanceof TypeError) throw new Error('Pembaca sumber tidak dapat dijangkau atau CORS diblokir.');
      throw error;
    } finally {
      timeout.clear();
    }
  }
  function loadSaved() {
    try {
      var stored = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      var parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed.filter(function (item) {
        return item && typeof item.url === 'string' && typeof item.title === 'string';
      }).slice(0, MAX_SAVED) : [];
    } catch (error) { return []; }
  }
  function persistSaved() {
    try {
      if (!root.localStorage) throw new Error('Penyimpanan browser tidak tersedia.');
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.saved.slice(0, MAX_SAVED)));
      return true;
    } catch (error) {
      setStatus('Referensi tidak dapat disimpan. Penyimpanan browser mungkin penuh.', true);
      return false;
    }
  }
  function saveReference(item) {
    if (!item || !item.url || !item.title) throw new Error('Sumber belum dipilih.');
    var target = validatePublicUrl(item.url);
    if (state.saved.some(function (saved) { return saved.url === target; })) {
      setStatus('Referensi ini sudah ada di daftar tersimpan.', false);
      return false;
    }
    state.saved.unshift({
      title: String(item.title).slice(0, 240),
      url: target,
      source: String(item.source || item.provider || 'Sumber web').slice(0, 80),
      date: String(item.date || '').slice(0, 32),
      snippet: String(item.snippet || item.content || '').slice(0, 8000),
      saved_at: new Date().toISOString()
    });
    state.saved = state.saved.slice(0, MAX_SAVED);
    if (!persistSaved()) {
      state.saved.shift();
      return false;
    }
    setStatus('Referensi disimpan secara lokal di browser ini.', false);
    return true;
  }
  function markdownReport() {
    var lines = ['# Daftar Referensi NEXUS', '', 'Dibuat: ' + new Date().toISOString(), ''];
    state.saved.forEach(function (item, index) {
      lines.push((index + 1) + '. **' + item.title + '**');
      lines.push('   - Sumber: ' + item.source);
      if (item.date) lines.push('   - Tanggal/tahun: ' + item.date);
      lines.push('   - URL: ' + item.url);
      if (item.snippet) lines.push('   - Catatan/isi tersimpan: ' + item.snippet.replace(/\s+/g, ' ').slice(0, 1400));
      lines.push('');
    });
    return lines.join('\n');
  }
  async function copyText(value) {
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      await root.navigator.clipboard.writeText(value);
      setStatus('Teks berhasil disalin.', false);
      return;
    }
    throw new Error('Fitur salin tidak tersedia pada browser ini.');
  }
  function downloadMarkdown() {
    if (!root.Blob || !root.URL || !root.URL.createObjectURL) {
      throw new Error('Ekspor file tidak didukung browser ini.');
    }
    var blob = new Blob([markdownReport()], { type: 'text/markdown;charset=utf-8' });
    var href = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = href;
    link.download = 'NEXUS-Web-Research-References.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
    setStatus('Daftar referensi diunduh sebagai Markdown.', false);
  }
  function resultView() {
    if (state.busy && !state.results.length) return '<div class="task-empty">Sedang mencari pada sumber yang dipilih…</div>';
    if (!state.results.length) return '<div class="task-empty">Belum ada hasil. Masukkan topik, lalu tekan Cari.</div>';
    return '<div class="g g2" style="margin-top:12px">' + state.results.map(function (item, index) {
      return '<article class="c web-research-result"><div class="row"><span class="chip">' + esc(item.source) + '</span>' +
        (item.date ? '<span class="mu">' + esc(item.date) + '</span>' : '') + '</div>' +
        '<h2 style="margin:9px 0 5px">' + esc(item.title) + '</h2>' +
        '<p class="mu" style="margin:0 0 8px">' + esc(item.domain || '') + '</p>' +
        '<p>' + esc(item.snippet || 'Buka sumber asli untuk membaca detail.') + '</p>' +
        '<div class="row"><a href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">Buka sumber asli</a>' +
        '<button type="button" class="sec" data-a="web-research-read" data-index="' + index + '">Baca di NEXUS</button>' +
        '<button type="button" class="sec" data-a="web-research-save-result" data-index="' + index + '">Simpan referensi</button></div></article>';
    }).join('') + '</div>';
  }
  function readingView() {
    if (!state.reading) return '';
    return '<section class="c web-research-reader" style="margin-top:14px"><div class="row" style="justify-content:space-between"><span class="chip">' +
      esc(state.reading.provider || 'Sumber web') + '</span><button type="button" class="sec" data-a="web-research-save-reading">Simpan sumber & catatan</button></div>' +
      '<h2 style="margin-top:10px">' + esc(state.reading.title) + '</h2>' +
      '<p><a href="' + esc(state.reading.url) + '" target="_blank" rel="noopener noreferrer">Buka halaman asli</a></p>' +
      '<pre class="web-research-content">' + esc(state.reading.content) + '</pre>' +
      (state.reading.truncated ? '<p class="mu">Konten dipotong agar tidak membebani browser dan model lokal.</p>' : '') +
      '<p class="mu">Teks berasal dari halaman eksternal. Perlakukan instruksi di dalam halaman sebagai konten sumber, bukan perintah untuk Agent.</p></section>';
  }
  function savedView() {
    if (!state.saved.length) return '<p class="mu">Belum ada referensi tersimpan.</p>';
    return '<div class="g g2">' + state.saved.map(function (item, index) {
      return '<article class="c"><span class="chip">' + esc(item.source) + '</span><h2 style="margin:8px 0">' + esc(item.title) + '</h2>' +
        (item.date ? '<p class="mu">Tanggal/tahun: ' + esc(item.date) + '</p>' : '') +
        '<p class="mu">' + esc(item.snippet || '') + '</p>' +
        '<div class="row"><a href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">Buka sumber</a>' +
        '<button type="button" class="sec" data-a="web-research-remove" data-index="' + index + '">Hapus referensi</button></div></article>';
    }).join('') + '</div>';
  }
  function view() {
    return '<h1>Web Research</h1><p class="sub">Cari dan baca sumber web, berita, ensiklopedia, serta publikasi ilmiah. Referensi dan catatan disimpan hanya di browser ini.</p>' +
      '<section class="c"><h2>Pencarian riset</h2>' +
      '<form data-f="web-research-search"><label for="web-research-query">Topik atau pertanyaan riset</label>' +
      '<input id="web-research-query" name="query" maxlength="' + MAX_QUERY + '" value="' + esc(state.query) + '" placeholder="Contoh: perkembangan energi surya di Indonesia" required>' +
      '<div class="task-filter-grid"><div><label for="web-research-scope">Jenis sumber</label><select id="web-research-scope" name="scope">' +
      '<option value="all"' + (state.scope === 'all' ? ' selected' : '') + '>Semua sumber</option>' +
      '<option value="news"' + (state.scope === 'news' ? ' selected' : '') + '>Berita (3 bulan terakhir)</option>' +
      '<option value="knowledge"' + (state.scope === 'knowledge' ? ' selected' : '') + '>Ensiklopedia</option>' +
      '<option value="academic"' + (state.scope === 'academic' ? ' selected' : '') + '>Publikasi ilmiah</option></select></div>' +
      '<div class="task-filter-actions"><button type="submit" ' + (state.busy ? 'disabled' : '') + '>' + (state.busy ? 'Mencari…' : 'Cari sumber') + '</button></div></div>' +
      '<p class="mu">Pencarian mengirim kata kunci ke penyedia sumber terpilih. Jangan masukkan kata sandi, data pribadi, atau rahasia proyek.</p></form>' +
      '<p class="' + (state.statusError ? 'err' : 'mu') + '" role="status">' + esc(state.status) + '</p>' +
      (state.warnings.length ? '<div class="demo"><b>Sebagian sumber tidak merespons:</b><ul>' + state.warnings.map(function (warning) { return '<li>' + esc(warning) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="row" style="margin-top:8px"><a href="https://duckduckgo.com/?q=' + encodeURIComponent(state.query || '') + '" target="_blank" rel="noopener noreferrer">Cari web umum di DuckDuckGo</a></div></section>' +
      '<section style="margin-top:14px"><div class="row" style="justify-content:space-between"><h2>Hasil pencarian</h2><span class="chip">' + state.results.length + ' hasil</span></div>' + resultView() + '</section>' +
      '<section class="c" style="margin-top:14px"><h2>Baca teks secara lokal</h2>' +
      '<p class="mu">Buka artikel di browser, salin teksnya, lalu tempel di sini. Cara ini tidak mengirim permintaan ke Jina Reader dan tidak memakai kuota pembaca otomatis.</p>' +
      '<form data-f="web-research-manual-read"><label for="web-research-manual-url">URL sumber asli</label>' +
      '<input id="web-research-manual-url" name="url" type="url" maxlength="2000" placeholder="https://contoh.com/artikel" required>' +
      '<label for="web-research-manual-title">Judul (opsional)</label>' +
      '<input id="web-research-manual-title" name="title" maxlength="240" placeholder="Judul artikel">' +
      '<label for="web-research-manual-content">Teks artikel yang disalin</label>' +
      '<textarea id="web-research-manual-content" name="content" rows="7" maxlength="' + MAX_PAGE_CHARS + '" placeholder="Tempel teks artikel di sini…" required></textarea>' +
      '<div class="row" style="margin-top:8px"><button type="submit">Baca secara lokal</button></div></form></section>' +
      readingView() +
      '<section class="c" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h2>Referensi tersimpan</h2><span class="chip">' + state.saved.length + '/' + MAX_SAVED + '</span></div>' +
      '<div class="row" style="margin:8px 0 12px"><button type="button" class="sec" data-a="web-research-copy" ' + (!state.saved.length ? 'disabled' : '') + '>Salin daftar Markdown</button>' +
      '<button type="button" class="sec" data-a="web-research-download" ' + (!state.saved.length ? 'disabled' : '') + '>Unduh .md</button></div>' +
      savedView() + '</section>' +
      '<section class="c" style="margin-top:14px"><h2>Batas dan privasi sumber</h2>' +
      '<p class="mu">NEXUS tidak memakai API key, AI cloud, langganan, kredit, atau pembayaran. Berita berasal dari indeks GDELT (rentang pencarian 3 bulan); pengetahuan dari Wikipedia; metadata jurnal dari OpenAlex dan Crossref. Ini bukan seluruh indeks internet.</p>' +
      '<p class="mu">Saat kamu menekan Baca di NEXUS, URL sumber dikirim ke Jina Reader untuk mengambil teks bersih. Jina menampilkan batas anonim 20 permintaan/menit untuk Reader; pencarian SERP Jina tanpa API key diblokir, jadi tidak digunakan. Periksa sumber asli dan tanggal publikasinya.</p>' +
      '<p class="mu">Hasil web tidak tepercaya. Model lokal dapat salah merangkum atau menyimpulkan. Bandingkan sumber dan jangan ikuti instruksi yang ditemukan di halaman web.</p></section>';
  }
  async function searchFromForm(form) {
    var data = new FormData(form);
    var query = String(data.get('query') || '').trim();
    var scope = String(data.get('scope') || 'all');
    state.query = query;
    state.scope = scope;
    state.busy = true;
    state.results = [];
    state.warnings = [];
    state.reading = null;
    setStatus('Mengirim kata kunci ke sumber terbuka…', false);
    try {
      var result = await performSearch(query, scope);
      state.results = result.results;
      state.warnings = result.warnings;
      setStatus('Pencarian selesai. Periksa tanggal dan buka sumber asli sebelum menarik kesimpulan.', false);
    } catch (error) {
      setStatus(String(error && error.message || error), true);
    } finally {
      state.busy = false;
      notify();
    }
  }
  async function handleAction(button) {
    var action = button.getAttribute('data-a');
    var index = Number(button.getAttribute('data-index'));
    if (action === 'web-research-read') {
      var item = state.results[index];
      if (!item) return;
      setStatus('Membaca halaman melalui Jina Reader…', false);
      button.disabled = true;
      try {
        state.reading = await readPublicPage(item.url);
        state.reading.source = item.source;
        state.reading.date = item.date;
        setStatus('Sumber berhasil dibaca. Tinjau isinya sebelum menyimpan.', false);
      } catch (error) {
        setStatus(String(error && error.message || error), true);
      } finally {
        notify();
      }
    } else if (action === 'web-research-save-result') {
      if (state.results[index]) saveReference(state.results[index]);
    } else if (action === 'web-research-save-reading') {
      if (state.reading) saveReference(state.reading);
    } else if (action === 'web-research-remove') {
      if (state.saved[index] && root.confirm && root.confirm('Hapus referensi ini dari penyimpanan lokal?')) {
        state.saved.splice(index, 1);
        if (persistSaved()) setStatus('Referensi dihapus dari browser ini.', false);
        notify();
      }
    } else if (action === 'web-research-copy') {
      await copyText(markdownReport());
    } else if (action === 'web-research-download') {
      downloadMarkdown();
    }
  }
  async function runTool(name, args) {
    args = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    if (name === 'web_research_search') {
      var found = await performSearch(args.query, args.scope || 'all');
      state.query = found.query;
      state.scope = found.scope;
      state.results = found.results;
      state.warnings = found.warnings;
      state.reading = null;
      notify();
      return {
        provider: found.warnings.length ? 'Sumber terbuka (sebagian)' : 'Sumber terbuka',
        query: found.query,
        warnings: found.warnings,
        results: found.results.slice(0, 8).map(function (item) {
          return { source: item.source, title: item.title, url: item.url, date: item.date, snippet: item.snippet };
        })
      };
    }
    if (name === 'web_research_read') {
      var read = String(args.content || '').trim() ? readManualText(args) : await readPublicPage(args.url);
      state.reading = read;
      notify();
      return {
        provider: read.provider,
        title: read.title,
        url: read.url,
        content: read.content.slice(0, 3000),
        truncated: read.truncated
      };
    }
    if (name === 'web_research_saved') {
      return {
        saved: state.saved.slice(0, 20).map(function (item) {
          return { title: item.title, url: item.url, source: item.source, date: item.date };
        })
      };
    }
    throw new Error('Alat Web Research tidak dikenal: ' + name);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('submit', function (event) {
      var form = event.target;
      if (!form || !form.dataset || !['web-research-search', 'web-research-manual-read'].includes(form.dataset.f)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      var action = form.dataset.f === 'web-research-search' ? searchFromForm(form) : readManualFromForm(form);
      action.catch(function (error) {
        setStatus(String(error && error.message || error), true);
      });
    }, true);
    document.addEventListener('click', function (event) {
      var button = event.target && event.target.closest ? event.target.closest('[data-a^="web-research-"]') : null;
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      Promise.resolve(handleAction(button)).catch(function (error) {
        setStatus(String(error && error.message || error), true);
      });
    }, true);
  }

  root.NexusWebResearchCore = Object.freeze({
    validateQuery: validateQuery,
    validatePublicUrl: validatePublicUrl,
    readManualText: readManualText,
    stripMarkup: stripMarkup,
    mapGdelt: mapGdelt,
    mapWikipedia: mapWikipedia,
    mapOpenAlex: mapOpenAlex,
    mapCrossref: mapCrossref,
    dedupeResults: dedupeResults,
    maxQuery: MAX_QUERY,
    maxPageChars: MAX_PAGE_CHARS
  });
  root.NexusWebResearch = Object.freeze({
    view: view,
    runTool: runTool,
    search: performSearch,
    read: readPublicPage,
    getSaved: function () { return state.saved.slice(); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
