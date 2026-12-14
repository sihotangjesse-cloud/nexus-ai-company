# NEXUS PERSONAL

**Versi 1.19.0 — Local Agent Conversation Memory**

NEXUS PERSONAL adalah aplikasi pribadi untuk satu pemilik. Kamu dapat mengelola proyek website, checklist, tugas, ide, catatan, dan laporan; menggunakan asisten generatif kecil di browser melalui WebAssembly; membaca repository GitHub publik; serta menjalankan Agent AI lokal dengan alat terbatas dan pencarian web melalui jembatan lokal.

## Sena Team Leader lokal v1.18.0

Di menu Koordinasi, jika model GGUF sudah dimuat (menu Asisten AI), Sena menjalankan alur kerja: memahami instruksi, memilih hingga tiga spesialis berdasarkan kata kunci, membagi tugas, memeriksa hasil (hasil kosong atau terlalu pendek diminta ulang satu kali), lalu menyusun laporan akhir untuk CEO. Hasil spesialis masuk ke daftar Tugas untuk kamu periksa.

Batas yang jujur: Sena dan semua spesialis adalah peran yang dijalankan bergantian oleh satu model lokal, bukan beberapa AI terpisah. Prosesnya bisa memakan beberapa menit di ponsel, model kecil bisa salah, dan Sena tidak menjalankan kode atau mengubah file. Tanpa model yang dimuat, Koordinasi tetap memakai template offline.

## Browser Web Research v1.15.0

Menu **Web Research** tersedia langsung di PWA tanpa Termux atau jembatan Python. Pencarian menggabungkan:

- GDELT untuk artikel berita dalam rentang pencarian tiga bulan.
- Wikipedia Bahasa Indonesia dan Inggris untuk penjelasan umum.
- OpenAlex dan Crossref untuk metadata publikasi ilmiah, penulis, tahun, serta DOI bila tersedia.
- Jina Reader untuk mengambil teks dari URL publik yang dipilih, dengan batas teks agar tidak membebani browser.

Hasil menampilkan sumber, tanggal bila tersedia, cuplikan, dan tautan ke halaman asli. Referensi dapat disimpan di browser ini, disalin sebagai Markdown, atau diunduh sebagai `.md`. Agent memperoleh alat `web_research_search`, `web_research_read`, dan `web_research_saved` sehingga alur riset dapat dijalankan tanpa Termux.

**Membaca artikel tanpa kuota Jina:** buka URL artikel di browser, salin teks yang diperlukan, lalu tempel bersama URL dan judulnya pada bagian **Baca teks secara lokal**. NEXUS memproses teks itu di perangkat tanpa permintaan ke Jina Reader. Teks yang ditempel tidak otomatis diverifikasi terhadap halaman asli; periksa kesesuaian dan tanggal sumber sendiri. Batas konten lokal adalah 12.000 karakter per artikel untuk menjaga penggunaan memori browser.

**Batas penting:** ini bukan indeks penuh seluruh internet dan tidak menjanjikan hasil pencarian umum seperti Google. Gunakan tautan DuckDuckGo di halaman Web Research untuk pencarian umum secara manual. GDELT berfokus pada berita dalam rentang tiga bulan; Wikipedia adalah ensiklopedia, bukan sumber akademik primer; OpenAlex/Crossref menyediakan metadata karya ilmiah, bukan jaminan akses teks lengkap. Jina Reader anonim memiliki batas penggunaan; dokumentasinya menyebut batas anonim Reader sekitar 20 permintaan per menit dan pencarian SERP anonim tidak digunakan.

Saat mencari, kata kunci dikirim ke sumber terkait. Saat membaca, URL publik dikirim ke Jina Reader. Jangan masukkan data pribadi, password, token, atau isi proyek rahasia ke kata kunci/URL. Hasil web adalah data tidak tepercaya; periksa tanggal dan sumber asli sebelum memakai kesimpulannya.

## Browser Project Workspace v1.14.0

- Buat dan kelola proyek web langsung dari PWA pada halaman **Browser Workspace** tanpa Termux atau Python bridge.
- Simpan file HTML, CSS, JavaScript/TypeScript, JSON, Markdown, SVG, dan YAML di IndexedDB browser.
- Agent dapat membuat proyek, membaca daftar/isi file, serta mengajukan perubahan hingga 10 file sekaligus.
- Tidak ada file yang diubah oleh Agent sebelum pemilik meninjau dan menyetujui usulannya.
- Antrean dibatasi maksimal 8 usulan aktif dan total 8 MB isi sebelum/sesudah; riwayat 12 usulan selesai terbaru disimpan sebagai metadata tanpa salinan isi file.
- Persetujuan dan pembatalan dilakukan secara atomik dalam transaksi IndexedDB; perubahan yang lebih baru dari tab lain akan membuat usulan lama ditolak, bukan menimpa file.
- Pratinjau hanya merender HTML/CSS dalam iframe sandbox dengan JavaScript dinonaktifkan; pemeriksaan ini bukan eksekusi aplikasi.
- Ekspor proyek sebagai ZIP untuk dipindahkan ke komputer. File tetap tersimpan pada browser dan alamat PWA yang sama, bukan di folder Android dan tidak tersinkron otomatis.

## Project Intelligence lokal v1.12.0

NEXUS kini memiliki modul pencarian konteks lokal untuk proyek, tugas, catatan, laporan, dan agenda yang sudah tersimpan pada browser ini. Asisten GGUF dapat menerima ringkasan proyek/tugas/catatan/laporan yang relevan dengan pertanyaan; Agent juga memperoleh alat `project_search` dan `project_context`.

Pencarian versi ini menggunakan pencocokan kata kunci lokal yang dibatasi ukuran hasilnya, bukan vector database atau embedding semantik. Data tidak disinkronkan dan tetap berada di localStorage perangkat/origin ini. Isi catatan dan laporan diperlakukan sebagai data, bukan instruksi sistem. Fitur ini membantu mengingat konteks kerja, tetapi kualitas jawaban tetap dibatasi oleh kemampuan model lokal yang dimuat.

## AI Agent Core v1.13.0

Agent lokal kini memakai mesin orkestrasi terpisah dan teruji. Satu instruksi dapat menjalankan maksimal enam pemanggilan alat, lalu mendapat satu keputusan tambahan untuk sintesis akhir. Agent memasukkan hasil alat sebelumnya ke keputusan berikutnya, dapat memilih jalur alternatif setelah error, dan mencegah pemanggilan identik berulang.

Daftar alat tetap dibatasi: pencarian konteks proyek lokal, pembacaan file workspace melalui jembatan lokal, pemeriksaan sintaks yang tersedia di jembatan, pembacaan repository GitHub publik, pencarian web melalui jembatan Python, serta usulan perubahan file. Usulan file berhenti menunggu persetujuan pemilik sebelum disimpan. Belum ada eksekusi kode aplikasi, commit/push GitHub, repository privat, atau akses shell bebas.

## Memori percakapan Agent lokal v1.19.0

Agent kini mengingat konteks percakapan sebelumnya saat kamu memberi instruksi lanjutan. Maksimal 12 pesan pengguna/jawaban disimpan di localStorage browser; hingga enam pesan terbaru (maksimal 1.400 karakter) diberikan kepada model GGUF lokal sebagai konteks. Riwayat ditandai sebagai data tidak tepercaya dan instruksi terbaru tetap menjadi prioritas. Gunakan **Bersihkan riwayat** untuk menghapusnya. Data tetap di browser pada perangkat/origin ini, tidak disinkronkan atau dikirim ke server, dan dapat hilang saat data situs dihapus. Jangan masukkan password, token, atau rahasia proyek.

## Aturan operasi pribadi

- Chat AI generatif menggunakan model GGUF yang kamu pilih dari perangkat dan diproses langsung di browser.
- Tidak ada permintaan inferensi ke layanan AI cloud, API key, akun AI, langganan, transaksi, atau kredit.
- Kode mesin WebAssembly dan file WASM diambil dari versi Wllama yang dipatok di jsDelivr hanya ketika kamu menekan tombol **Muat model lokal**. Pengambilan file mesin pertama kali memerlukan koneksi internet.
- File model GGUF diunduh sendiri dari repositori model resmi, lalu dipilih dari perangkat. Isi percakapan dan file model pilihan tidak diunggah oleh NEXUS ke layanan AI.
- NEXUS menggunakan browser Worker/WebAssembly untuk inferensi CPU satu thread. Tidak ada server AI localhost atau backend AI.
- Server Python lokal di Android/Windows menyajikan aplikasi dan menyediakan workspace file pada alamat loopback perangkat. Server ini bukan server AI dan tidak dapat diakses dari jaringan luar.

Backend lama tetap ada di repositori untuk riwayat/pengujian, tetapi antarmuka pribadi memblokir endpoint backend. Jangan mengatur API key atau menjalankan backend lama untuk mode ini.

## Buka aplikasi

### Windows
1. Unduh [ZIP branch main](https://github.com/sihotangjesse-cloud/nexus-ai-company/archive/refs/heads/main.zip).
2. Ekstrak ZIP.
3. Klik dua kali **Buka-NEXUS-Personal.bat** untuk memakai ruang kerja biasa.
4. Laptop dengan RAM 2 GB tidak direkomendasikan untuk menjalankan model bahasa lokal. Gunakan Dashboard, Proyek, Website Studio, Catatan, dan fitur kerja tanpa memuat model.

### Android tanpa Termux (PWA — cara termudah)

Setelah GitHub Pages diaktifkan untuk repository ini (Settings → Pages → Build and deployment → Source: **GitHub Actions**) dan workflow **Deploy NEXUS PWA** berhasil, buka:

https://sihotangjesse-cloud.github.io/nexus-ai-company/

Di Chrome Android, buka menu ⋮ lalu pilih **Install app** atau **Add to Home screen** (nama menu dapat berbeda). NEXUS tidak memerlukan Termux, Python, Node.js, API key, atau server lokal untuk fitur browser.

Mode PWA mendukung Dashboard, proyek website, Website Studio, tugas, catatan, kalender, laporan, backup, Asisten GGUF lokal, dan GitHub Explorer publik. Shell aplikasi disimpan di cache browser setelah kunjungan pertama; koneksi internet tetap diperlukan untuk GitHub, pencarian web, dan unduhan awal engine WebAssembly dari jsDelivr.

**Batasan PWA:** File Workspace, akses file di folder Android, pemeriksaan sintaks melalui Python/Node, dan alat Agent yang memakai jembatan `/__nexus` tetap memerlukan server lokal melalui Termux. Web Research di browser dan alat Agent `web_research_*` dapat digunakan tanpa jembatan lokal. Alat pencarian lama `web_search` masih memerlukan jembatan Python.

Data NEXUS disimpan di `localStorage` browser dan tidak disinkronkan ke server. Penyimpanan di alamat GitHub Pages terpisah dari `http://127.0.0.1:4173/`; untuk memindahkan data, ekspor backup dari satu origin lalu impor pada origin lainnya. Situs dan repository bersifat publik, jadi jangan masukkan rahasia atau informasi sensitif.

### Android lokal dengan Termux (opsional — untuk File Workspace)

1. Ekstrak ZIP repo ke folder perangkat.
2. Siapkan Termux dan Python. Di Termux jalankan `pkg install python` satu kali.
3. Masuk ke folder repo yang sudah diekstrak.
4. Jalankan `bash scripts/start-nexus-android.sh`.
5. Buka `http://127.0.0.1:4173/` di Chrome pada perangkat yang sama.
6. Server hanya terikat ke `127.0.0.1`; jangan ubah alamat bind menjadi `0.0.0.0`.

Launcher lokal menjalankan aplikasi dan jembatan File Workspace pada alamat loopback yang sama. Untuk penyimpanan bersama Android, jalankan `termux-setup-storage` satu kali dan izinkan akses.

## Asisten AI generatif lokal

Buka menu **Asisten AI**. Unduh sendiri model instruksi GGUF kecil dari repositori resmi [Qwen2.5-0.5B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF), lalu pilih varian kuantisasi **Q4_K_M** (sekitar 491 MB pada halaman repositori saat dokumentasi ini diperiksa).

1. Pilih file `.gguf` dari penyimpanan perangkat.
2. Tekan **Muat model lokal** dan tunggu pemuatan selesai.
3. Tulis pertanyaan singkat. Jawaban dibuat oleh model yang sedang berjalan di perangkat.
4. Tekan **Lepas model** ketika selesai untuk membebaskan memori.
5. Gunakan **Hapus percakapan** untuk menghapus riwayat chat lokal.

Batas implementasi saat ini: context 2.048 token, satu thread CPU, dan maksimal 256 token output per jawaban. Perangkat perlu ruang RAM tambahan di luar ukuran file model. Pada ponsel kelas pemula, model dapat berjalan lambat, browser bisa berhenti karena memori, atau pemuatan dapat gagal. Mulailah dari model 0.5B Q4; ini hanya uji awal, bukan jaminan kompatibel pada setiap perangkat.

Untuk Galaxy A05s/SM-A057F, varian memori perangkat dapat berbeda. Pada varian RAM 4 GB, tutup aplikasi lain sebelum mencoba. Laptop lama dengan RAM 2 GB tidak cocok untuk inferensi model tersebut.

**Keterbatasan kualitas:** model 0.5B jauh lebih kecil dan biasanya kurang cermat daripada ChatGPT atau model cloud besar. Jawaban dapat keliru, dangkal, atau tidak mengikuti instruksi. Gunakan untuk draf, ide sederhana, dan latihan; verifikasi fakta penting. Prompt keselamatan aplikasi bukan jaminan bahwa model kecil akan selalu patuh.

Asisten model GGUF masih hanya menghasilkan teks dan belum dapat memanggil alat secara otomatis, mencari internet, atau mengakses GitHub. Fitur File Workspace adalah alat terpisah yang hanya membaca/menyimpan file setelah persetujuan pemilik. Jangan masukkan sandi atau informasi pribadi/sensitif ke percakapan.

## File Workspace lokal v1.7.0

Jalankan `bash scripts/start-nexus-android.sh` di Termux, lalu buka `http://127.0.0.1:4173/` dan pilih **File Workspace**. Di Android, jalankan `termux-setup-storage` sekali lalu izinkan akses file agar folder `NEXUS-Workspace` berada di penyimpanan bersama. Tanpa izin tersebut, folder dibuat di ruang privat Termux. Windows dapat memakai `Start-NEXUS-Workspace.bat` dengan Python 3.

Fitur awal: daftar folder dan file teks, baca file, usulkan file baru/perubahan, lihat isi sebelum/sesudah, lalu setujui penyimpanan. Tidak ada tombol hapus. File dibatasi ke ekstensi teks yang diizinkan, maksimal 512 KB untuk dibaca dan 256 KB untuk perubahan; file tersembunyi/sensitif dan path di luar workspace diblokir.

Tombol **Periksa sintaks** hanya memeriksa Python (AST), JavaScript (`node --check`), dan JSON. Kode proyek tidak dijalankan. Pemeriksaan JavaScript membutuhkan Node.js. Workspace tidak otomatis tersinkronisasi ke GitHub atau antarperangkat; pindahkan/backup folder sendiri.

## GitHub Explorer publik hanya-baca v1.8.0

Menu **GitHub** dapat membuka folder dan membaca file teks dari repository publik melalui GitHub REST API. Masukkan format `owner/repo`, branch, dan path folder. Pilih file untuk membaca isinya dan gunakan **Salin isi file** jika ingin memindahkannya ke File Workspace.

Fitur ini hanya membuat permintaan HTTPS GET ke `api.github.com` setelah kamu menekan tombol. Tidak meminta token, tidak mengakses repository privat, dan tidak bisa mengubah file, branch, commit, atau push ke GitHub. Isi chat AI dan file workspace lokal tidak dikirim. File teks dibatasi 512 KB.

GitHub mendokumentasikan batas permintaan REST tanpa autentikasi sebesar 60 permintaan per jam per alamat IP. Jika kuota habis, tunggu hingga jendela batas berakhir. Baca dokumentasi resmi [GitHub REST API rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) dan [CORS](https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests).

## Local AI Agent + Web Research v1.15.0

Pada halaman **Asisten AI**, bagian **Agent AI · Pemanggilan alat lokal** memungkinkan model GGUF lokal memilih alat untuk:

- Membaca daftar file dan isi file teks dari folder `NEXUS-Workspace` lokal.
- Membaca daftar folder dan file teks dari repository GitHub publik melalui HTTPS GET tanpa token.
- Mencari dan membaca sumber terbuka melalui `web_research_search` dan `web_research_read` langsung dari PWA tanpa Termux.
- Memeriksa sintaks Python, JavaScript, dan JSON tanpa menjalankan kode proyek.
- Menyiapkan usulan file baru/perubahan di workspace lokal, menampilkan isi sebelum/sesudah, lalu menunggu persetujuan eksplisit sebelum menyimpan.

Web Research menerima kata kunci 2–180 karakter dan menggabungkan GDELT, Wikipedia ID/EN, OpenAlex, serta Crossref. Hasil berisi metadata dan tautan sumber; membaca halaman memakai Jina Reader. Hanya kata kunci pencarian atau URL sumber yang dipilih yang dikirim ke penyedia terkait. Percakapan, isi workspace, dan rahasia tidak dikirim. Ini bukan pencarian penuh seluruh internet; gunakan tautan DuckDuckGo untuk pencarian umum secara manual. Layanan publik memiliki batas penggunaan dan bisa gagal.

Agent menjalankan paling banyak enam langkah alat per instruksi. Model lokal harus menghasilkan permintaan alat dalam format JSON; bila format tidak valid, alat tidak dijalankan. Isi file/repository dan hasil web diperlakukan sebagai data tidak tepercaya. Tidak ada penghapusan file, akses repository privat, token GitHub, commit/push, eksekusi program, atau terminal bebas. Pemeriksaan sintaks bukan eksekusi kode.

Untuk mencoba Agent tanpa Termux, buka PWA, muat file GGUF, lalu gunakan bagian Agent di halaman **Asisten AI** dan minta riset topik tertentu. Web Research menggunakan internet dan penyedia publik. File Workspace perangkat tetap memerlukan jembatan lokal; Browser Project Workspace tetap berjalan di browser. Pembacaan GitHub hanya mendukung repository publik.

## Ruang proyek website

Buka **Proyek → Proyek website baru**. Isi nama, jenis website, tujuan, teknologi, dan target tanggal. NEXUS membuat checklist lokal yang terhubung dengan ruang proyek.

Jenis proyek: company profile, landing page, portfolio, toko online, blog, dan web app/dashboard. Checklist dibagi ke peran virtual untuk koordinasi, riset, perencanaan, desain, penulisan, SEO, pengembangan, dan QA. Peran tersebut adalah template kerja lokal, bukan beberapa model AI yang berjalan di latar belakang.

Di detail proyek pilih **Unduh website HTML** untuk menghasilkan halaman statis yang bisa dibuka dan diedit lagi.

## Website Studio offline

Edit nama brand, label, judul, deskripsi, teks tombol, warna utama, tiga kartu fitur, bagian tentang, dan kontak. Pratinjau berubah saat konten diedit. Simpan perubahan pada proyek lalu unduh satu file HTML mandiri. Pratinjau menggunakan iframe sandbox tanpa JavaScript atau aset eksternal. Hasilnya frontend statis, bukan sistem database, login, API, pembayaran, atau hosting.

## Fitur pribadi lain

- Dashboard proyek, tugas, progres, dan tenggat.
- Catatan dan ide pribadi dengan enam kategori, pin, dan hapus.
- Tugas manual, filter, serta daftar pekerjaan per proyek.
- Tim virtual offline berbasis template.
- Kalender, agenda, laporan harian/mingguan, dan ekspor CSV.
- Backup JSON biasa atau terenkripsi dan pemulihan data.

## Data dan privasi

- Proyek, tugas, chat, catatan, agenda, dan laporan disimpan di `localStorage` browser pada perangkat.
- Riwayat asisten lokal juga disimpan di `localStorage`; data aktif tidak dienkripsi.
- Tidak ada akun online, PIN aplikasi, atau sinkronisasi antarperangkat.
- Backup JSON biasa tidak terenkripsi. Backup terenkripsi hanya melindungi file ekspor, bukan data aktif browser.
- Kode engine/WASM diunduh dari jsDelivr saat kamu meminta memuat model. CDN dapat melihat metadata koneksi unduhan, tetapi teks prompt tidak dikirim ke sana oleh fitur inferensi lokal.
- Buat backup berkala dan jangan berbagi perangkat/browser profile dengan orang yang tidak dipercaya.

## Pemeriksaan kode

GitHub Actions menjalankan instalasi dari lockfile, pemeriksaan sintaks frontend, tes otomatis Node.js, dan tes API jembatan workspace Python. Tes memeriksa batas loopback, path traversal, persetujuan penyimpanan, konflik file, dan pemeriksaan sintaks tanpa menjalankan kode. Keberhasilan CI tidak menggantikan uji langsung di ponsel.
## Pemulihan deploy GitHub Pages

- Push ke `main` atau pemicu manual `workflow_dispatch` membuat run deployment baru.
- Bila langkah Deploy gagal saat membaca metadata artefak setelah upload berhasil, periksa jumlah artefak `github-pages` pada run tersebut.
- Hindari mengulang hanya job Deploy berkali-kali pada run yang sama: percobaan ulang dapat meninggalkan lebih dari satu artefak dengan nama sama dan membuat aksi Deploy menolak memilihnya.
- Untuk pemulihan, gunakan run workflow yang baru agar satu artefak `github-pages` dibuat dalam konteks run baru. Pastikan commit yang dipublikasikan adalah HEAD `main`.
