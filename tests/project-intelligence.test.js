import test from 'node:test';
import assert from 'node:assert/strict';

await import('../public/project-intelligence.js');
const intel = globalThis.NexusProjectIntelligence;

const fixture = {
  projects: [
    { id: 10, name: 'Website Portofolio', type: 'portfolio', status: 'Berjalan', objective: 'Membuat portofolio web pribadi untuk menampilkan proyek coding.', stack: 'HTML, CSS, JavaScript', targetDate: '2027-01-15', createdAt: 100 },
    { id: 20, name: 'Riset Bisnis', type: 'blog', status: 'Perencanaan', objective: 'Mempelajari kebutuhan pasar UMKM.', stack: 'HTML', targetDate: '', createdAt: 200 }
  ],
  tasks: [
    { id: 1, projectId: '10', t: 'Buat halaman proyek', brief: 'Buat kartu untuk tiga proyek utama.', st: 'Sedang dikerjakan', pg: 40, pri: 'Tinggi', due: '2027-01-10', result: 'Kerangka HTML selesai.' },
    { id: 2, projectId: '10', t: 'Periksa tampilan mobile', brief: 'Uji layout pada layar kecil.', st: 'Belum dikerjakan', pg: 0, pri: 'Sedang', due: '', result: '' },
    { id: 3, projectId: '20', t: 'Wawancara calon pelanggan', brief: 'Susun daftar pertanyaan riset.', st: 'Belum dikerjakan', pg: 0, pri: 'Rendah', due: '', result: '' }
  ],
  notes: [
    { id: 4, title: 'Ide desain portofolio', body: 'Gunakan layout sederhana dengan navigasi proyek dan bagian tentang.', category: 'Website', updatedAt: 500 }
  ],
  reports: [{ title: 'Laporan uji website', body: 'Halaman proyek perlu diuji pada perangkat Android.' }],
  events: [{ id: 5, title: 'Tinjau portofolio', date: '2027-01-08', type: 'Review' }]
};

test('search finds matching project, related task, note and report from local data', () => {
  const result = intel.search('portofolio website', 12, fixture);
  assert.ok(result.results.some(item => item.kind === 'project' && item.projectId === '10'));
  assert.ok(result.results.some(item => item.kind === 'task' && item.projectId === '10'));
  assert.ok(result.results.some(item => item.kind === 'note'));
  assert.ok(result.results.some(item => item.kind === 'report'));
  assert.ok(result.totalMatches >= result.results.length);
});

test('project context includes only tasks linked to the selected project', () => {
  const context = intel.getProjectContext('10', fixture);
  assert.equal(context.project.name, 'Website Portofolio');
  assert.equal(context.taskCount, 2);
  assert.ok(context.tasks.every(task => task.id === '1' || task.id === '2'));
  assert.equal(intel.getProjectContext('unknown', fixture), null);
});

test('context builder combines relevant project details within the fixed character budget', () => {
  const context = intel.buildContext('status proyek portofolio', fixture);
  assert.match(context, /Website Portofolio/);
  assert.match(context, /Buat halaman proyek/);
  assert.match(context, /KONTEKS NEXUS DARI PENYIMPANAN LOKAL/);
  assert.ok(context.length <= intel.limits.maxContextChars);
});

test('state provider is read lazily and can be disconnected', () => {
  intel.setStateProvider(() => fixture);
  assert.ok(intel.search('riset bisnis').results.some(item => item.kind === 'project' && item.title === 'Riset Bisnis'));
  intel.setStateProvider(null);
  assert.equal(intel.search('riset bisnis').totalMatches, 0);
});

test('search limits results and returns a safe empty result for blank queries', () => {
  const result = intel.search('', 99, fixture);
  assert.ok(result.results.length <= intel.limits.maxResults);
  assert.equal(result.query, '');
});
