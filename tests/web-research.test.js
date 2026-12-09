import test from 'node:test';
import assert from 'node:assert/strict';

await import('../public/web-research.js');
const core = globalThis.NexusWebResearchCore;
const research = globalThis.NexusWebResearch;

test('Web Research validates bounded search queries and public source URLs', () => {
  assert.equal(core.validateQuery('  AI   agents  '), 'AI agents');
  assert.throws(() => core.validateQuery('x'), /2–180/);
  assert.throws(() => core.validateQuery('a'.repeat(181)), /2–180/);
  assert.equal(core.validatePublicUrl('https://example.org/article#section'), 'https://example.org/article');
  for (const url of [
    'javascript:alert(1)',
    'file:///etc/passwd',
    'http://localhost:3000',
    'http://127.0.0.1/private',
    'https://192.168.1.10/admin',
    'https://user:pass@example.org/',
    'https://example.org:8080/'
  ]) assert.throws(() => core.validatePublicUrl(url));
});

test('Web Research strips source markup before displaying snippets', () => {
  assert.equal(core.stripMarkup('<b>Solar</b> &amp; <i>wind</i>'), 'Solar & wind');
});

test('GDELT and Wikipedia adapters normalize public sources with dates and citations', () => {
  const news = core.mapGdelt({ articles: [{
    title: 'Solar project update', url: 'https://news.example.org/solar',
    domain: 'news.example.org', seendate: '20261208T120000Z', language: 'Indonesian'
  }] });
  assert.equal(news.length, 1);
  assert.equal(news[0].kind, 'news');
  assert.match(news[0].date, /20261208/);
  assert.equal(core.mapGdelt({ articles: [{ title: 'Bad URL', url: 'javascript:alert(1)' }] }).length, 0);

  const wiki = core.mapWikipedia({ query: { search: [{ pageid: 42, title: 'Energi surya', snippet: 'Panel <b>surya</b>' }] } }, 'id');
  assert.equal(wiki[0].url, 'https://id.wikipedia.org/?curid=42');
  assert.equal(wiki[0].snippet, 'Panel surya');
});

test('Academic adapters preserve DOI, title, authors and year without API keys', () => {
  const openAlex = core.mapOpenAlex({ results: [{
    doi: 'https://doi.org/10.1000/example', title: 'Solar cells',
    publication_year: 2025, cited_by_count: 9,
    authorships: [{ author: { display_name: 'A. Researcher' } }]
  }] });
  assert.equal(openAlex[0].url, 'https://doi.org/10.1000/example');
  assert.match(openAlex[0].snippet, /A\. Researcher/);
  const crossref = core.mapCrossref({ message: { items: [{
    DOI: '10.1000/sample', title: ['Solar energy review'],
    URL: 'https://doi.org/10.1000/sample',
    author: [{ given: 'B.', family: 'Scholar' }],
    published: { 'date-parts': [[2024, 3, 1]] }
  }] } });
  assert.equal(crossref[0].date, '2024');
  assert.match(crossref[0].snippet, /B\. Scholar/);
});

test('Web Research search tool combines source adapters and returns linkable results', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    let payload;
    if (url.includes('api.gdeltproject.org')) {
      payload = { articles: [{ title: 'News source', url: 'https://news.example.org/item', domain: 'news.example.org', seendate: '20261208T120000Z' }] };
    } else if (url.includes('wikipedia.org')) {
      payload = { query: { search: [{ pageid: 9, title: 'Example topic', snippet: 'Overview of topic' }] } };
    } else if (url.includes('api.openalex.org')) {
      payload = { results: [{ doi: 'https://doi.org/10.1000/openalex', title: 'Research A', publication_year: 2026 }] };
    } else if (url.includes('api.crossref.org')) {
      payload = { message: { items: [{ DOI: '10.1000/crossref', title: ['Research B'], URL: 'https://doi.org/10.1000/crossref', published: { 'date-parts': [[2025]] } }] } };
    } else {
      throw new Error('Unexpected URL: ' + url);
    }
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await research.runTool('web_research_search', { query: 'clean energy', scope: 'all' });
    assert.equal(result.query, 'clean energy');
    assert.ok(result.results.length >= 4);
    assert.ok(result.results.every(item => /^https?:\/\//.test(item.url)));
    assert.equal(result.warnings.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Web Research reader sends only a public URL to its reader provider and bounds the returned text', async () => {
  const originalFetch = globalThis.fetch;
  let calledUrl = '';
  globalThis.fetch = async (input) => {
    calledUrl = String(input);
    return new Response(JSON.stringify({
      code: 200,
      data: { title: 'Example article', url: 'https://example.org/article', content: 'A'.repeat(14000) }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await research.runTool('web_research_read', { url: 'https://example.org/article' });
    assert.match(calledUrl, /^https:\/\/r\.jina\.ai\/https:\/\/example\.org\/article$/);
    assert.equal(result.title, 'Example article');
    assert.equal(result.content.length, 3000);
    assert.equal(result.truncated, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Agent saved-reference tool returns local citation metadata without network access', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('Network must not be called.'); };
  try {
    const result = await research.runTool('web_research_saved', {});
    assert.ok(Array.isArray(result.saved));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Manual article reading processes pasted text without any network request', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('Manual reading must not make a network request.'); };
  try {
    const result = await research.runTool('web_research_read', {
      url: 'https://example.org/manual-article',
      title: 'Artikel ditempel',
      content: 'Paragraf pertama artikel.\\n\\nParagraf kedua dengan informasi penting.'
    });
    assert.equal(result.provider, 'Teks lokal · tanpa permintaan Jina');
    assert.equal(result.title, 'Artikel ditempel');
    assert.equal(result.content, 'Paragraf pertama artikel.\\n\\nParagraf kedua dengan informasi penting.');
    assert.equal(result.url, 'https://example.org/manual-article');
    assert.equal(result.truncated, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Manual article reading rejects empty text and unsafe source URLs', () => {
  assert.throws(() => core.readManualText({ url: 'https://example.org/article', content: '  ' }), /Tempel teks artikel/);
  assert.throws(() => core.readManualText({ url: 'http://127.0.0.1/private', content: 'Private content' }), /Alamat IP langsung ditolak/);
});

test('Web Research view offers a local paste route that does not require Jina Reader', () => {
  const markup = research.view();
  assert.match(markup, /web-research-manual-read/);
  assert.match(markup, /Baca secara lokal/);
  assert.match(markup, /tidak mengirim permintaan ke Jina Reader/);
});
