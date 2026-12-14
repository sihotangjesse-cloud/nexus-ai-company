# Panduan NEXUS PERSONAL 1.18.0

NEXUS PERSONAL adalah ruang kerja satu pemilik dengan asisten GGUF lokal opsional, Browser Project Workspace di IndexedDB, dan File Workspace lokal melalui jembatan Python loopback. Browser Workspace berjalan dari PWA tanpa Termux. Tidak ada AI API cloud, API key, transaksi, kredit, langganan, atau server AI.

## Sena Team Leader lokal v1.18.0

1. Buka **Asisten AI** dan muat model GGUF.
2. Buka **Koordinasi**, tulis brief (misalnya "riset pasar dan tulis caption toko kopi"), lalu tekan **Jalankan Sena (model lokal)**.
3. Sena memilih spesialis, membagi tugas, memeriksa hasil, dan menulis laporan akhir. Kemajuan tampil di layar; di ponsel prosesnya bisa memakan beberapa menit.
4. Periksa setiap hasil di menu **Tugas**. Hasil spesialis menunggu pemeriksaanmu.

Semua peran dijalankan bergantian oleh satu model lokal (simulasi peran). Laporan yang disusun otomatis tanpa model diberi label. Agent kini juga memberi peringatan jika jawaban akhirnya mengaku melakukan tindakan yang tidak punya alat, seperti commit, push, atau menjalankan tes.

## Browser Web Research v1.15.0

1. Buka menu **Web Research**.
2. Masukkan topik riset, misalnya perkembangan energi surya di Indonesia.
3. Pilih Semua Sumber, Berita, Ensiklopedia, atau Publikasi Ilmiah.
4. Tekan **Cari sumber**. Hasil mencantumkan provider, judul, tanggal/tahun bila tersedia, cuplikan, dan URL.
5. Tekan **Baca di NEXUS** untuk membaca teks halaman publik melalui Jina Reader.
6. Tekan **Simpan referensi** pada hasil atau **Simpan sumber & catatan** pada panel bacaan.
7. Gunakan **Salin daftar Markdown** atau **Unduh .md** untuk mengekspor referensi yang tersimpan.
8. Untuk membaca artikel tanpa memakai kuota Jina Reader, buka artikel di browser, salin teksnya, lalu tempel URL, judul, dan teks ke bagian **Baca teks secara lokal**. Tekan **Baca secara lokal**. Teks diproses di browser tanpa permintaan ke layanan pembaca eksternal.

Sumber: GDELT untuk berita dalam rentang tiga bulan, Wikipedia ID/EN untuk ensiklopedia, OpenAlex dan Crossref untuk metadata karya ilmiah, serta Jina Reader untuk membaca URL publik. Tidak diperlukan API key, akun berbayar, langganan, atau Termux.

**Batas dan privasi:** fitur ini tidak mencari seluruh internet seperti mesin pencari umum. Untuk pencarian umum, gunakan tautan DuckDuckGo yang tersedia dan lakukan pencarian manual. Kata kunci dikirim ke provider pencarian; URL publik yang dipilih dikirim ke Jina Reader. Hasil bisa terbatas, tidak lengkap, atau gagal karena kuota/CORS/provider. Dokumentasi Jina menyebut batas Reader anonim sekitar 20 permintaan per menit; layanan SERP anonim tidak digunakan. Jangan masukkan data pribadi, token, password, atau rahasia proyek. Selalu buka sumber asli dan periksa tanggalnya.

## Browser Project Workspace v1.14.0

1. Buka menu **Browser Workspace** untuk membuat proyek baru.
2. Beri nama proyek. Buat file seperti `index.html`, `styles.css`, dan `app.js`, atau pilih file yang ada untuk mengajukan perubahan.
3. Agent dapat membuat/membaca proyek browser dan mengusulkan perubahan beberapa file sekaligus. Untuk usulan Agent, buka halaman ini untuk membandingkan isi sebelum/sesudah.
4. Tekan **Setujui seluruh perubahan** hanya setelah kamu meninjau semua file. Tombol Batalkan membatalkan usulan tanpa mengubah file.
5. Tekan **Perbarui pratinjau** untuk melihat HTML/CSS. JavaScript proyek tidak dijalankan di pratinjau.
6. Gunakan **Ekspor ZIP** untuk mengunduh seluruh file proyek.

**Batas penting:** maksimal 60 file dan 2 MB per proyek; maksimal 256 KB per file dan 10 file per usulan. Antrean global dibatasi maksimal 8 usulan aktif dan total 8 MB isi sebelum/sesudah. Persetujuan dan pembatalan diperiksa dalam transaksi IndexedDB yang sama dengan perubahan status; jika file sudah berubah di tab lain, persetujuan ditolak untuk mencegah penimpaan. Setelah disetujui atau dibatalkan, isi usulan dihapus dari riwayat; hanya metadata 12 usulan selesai terbaru yang disimpan, usulan selesai yang lebih lama akan dihapus saat workspace dibuka. Path traversal, file tersembunyi/rahasia, dan binary diblokir. Penyimpanan hanya berada di IndexedDB browser pada alamat NEXUS ini; data tidak otomatis tersinkron dan tidak langsung masuk ke folder Android. Simpan backup/ZIP secara berkala.

## Project Intelligence lokal

NEXUS PERSONAL v1.12.0 dapat mencari kata kunci pada proyek, tugas, catatan, laporan, dan agenda yang sudah tersimpan di localStorage browser yang sedang digunakan. Modul ini tidak mengunggah data ke AI cloud dan tidak menyinkronkan data antarperangkat.

Asisten GGUF menyisipkan konteks proyek/tugas/catatan/laporan yang relevan ke prompt lokal, dengan batas ukuran konteks 2.600 karakter. Agent mempunyai dua alat tambahan:
- `project_search`: mencari proyek, tugas, catatan, atau laporan berdasarkan kata kunci.
- `project_context`: membaca detail proyek dan tugas yang terhubung ke proyek tersebut.

Pencarian ini berupa pencocokan kata kunci terukur, bukan vector embedding atau pencarian semantik. Catatan dan hasil pencarian tetap diperlakukan sebagai data tidak tepercaya, bukan instruksi sistem. Jika informasi tidak tercatat atau kata kunci tidak cocok, hasil bisa kosong. Kecerdasan dan ketepatan jawaban tetap bergantung pada model GGUF yang digunakan.

## AI Agent Core v1.13.0

1. Muat model GGUF di halaman Asisten AI.
2. Berikan tugas spesifik di bagian Agent AI.
3. Agent memutuskan alat yang relevan, menjalankannya satu per satu, membaca hasil, lalu memilih langkah berikutnya.
4. Maksimal enam pemanggilan alat diizinkan dalam satu instruksi. Setelah itu Agent mencoba membuat ringkasan akhir.
5. Lihat bagian **Langkah yang dijalankan** untuk alasan, hasil, dan error tiap alat.
6. Jika Agent menyiapkan perubahan file, periksa pratinjau dan tekan **Setujui & simpan** hanya setelah kamu menyetujuinya. Jika batal, file tidak diubah.

Agent mencegah pengulangan alat dengan argumen yang sama dan dapat mencoba pendekatan lain setelah alat gagal. Model tetap berjalan lokal; tidak ada AI API, kredit, langganan, atau transaksi. Kualitas perencanaan, pemilihan alat, dan format JSON masih tergantung kemampuan model GGUF yang dipilih. Model kecil dapat salah memilih alat atau menghasilkan format yang tidak valid.

## 1. Menjalankan NEXUS di Android tanpa Termux (PWA)

Setelah GitHub Pages diaktifkan di Settings → Pages → Build and deployment → Source: **GitHub Actions**, dan workflow Deploy NEXUS PWA berhasil, buka https://sihotangjesse-cloud.github.io/nexus-ai-company/ melalui Chrome Android.

1. Buka alamat PWA di atas.
2. Tunggu pemuatan pertama selesai saat internet tersedia.
3. Buka menu Chrome ⋮ lalu pilih **Install app** atau **Add to Home screen**.
4. Jalankan NEXUS dari ikon layar utama.

Mode ini tidak membutuhkan Termux, Python, Node.js, API key, atau server lokal untuk Dashboard, proyek website, Website Studio, tugas, catatan, kalender, laporan, backup, Asisten GGUF lokal, dan GitHub Explorer publik. Service worker menyimpan shell statis aplikasi agar dapat dibuka lagi setelah kunjungan pertama.

Koneksi internet tetap diperlukan untuk GitHub, pencarian web, dan mengunduh engine WebAssembly/WASM Wllama dari jsDelivr pada penggunaan awal. Isi prompt dan inferensi GGUF tetap berlangsung di browser.

PWA tidak menyediakan File Workspace, akses langsung ke folder Android, pemeriksaan sintaks melalui jembatan Python/Node, atau alat Agent yang membutuhkan endpoint lokal `/__nexus`. Web Research dan alat Agent `web_research_*` tersedia langsung dari PWA tanpa Termux. Fitur File Workspace perangkat tetap menggunakan server lokal. Untuk fitur tersebut gunakan cara lokal di bawah.

Data browser GitHub Pages terpisah dari data pada `http://127.0.0.1:4173/`. Ekspor backup dari satu origin lalu impor pada origin lain untuk memindahkan data. Situs GitHub Pages dan repository bersifat publik; jangan masukkan rahasia atau data sensitif.

## 1A. Menjalankan NEXUS secara lokal di Android (opsional)

1. Unduh ZIP repo dan ekstrak ke folder penyimpanan Android.
2. Buka Termux. Jika Python belum ada, jalankan `pkg install python`.
3. Masuk ke folder hasil ekstrak repo. Nama folder bergantung pada lokasi dan nama ZIP.
4. Jalankan `bash scripts/start-nexus-android.sh`.
5. Biarkan Termux tetap berjalan.
6. Buka Chrome pada ponsel yang sama, lalu ketik `http://127.0.0.1:4173/`.

Server Python menyajikan aplikasi dan jembatan File Workspace, dan hanya mendengarkan `127.0.0.1`. Server tersebut bukan server AI dan tidak dapat diakses melalui jaringan Wi-Fi oleh perangkat lain. Jangan ubah alamat bind ke `0.0.0.0`.

Untuk penyimpanan bersama, jalankan `termux-setup-storage` satu kali dan izinkan akses file Android. Jika izin tidak diberikan, workspace berada di ruang privat Termux.

## 2. File Workspace lokal pada Android

File Workspace memberi akses terbatas ke satu folder proyek di perangkat. Ini adalah alat terpisah dari model AI lokal; model GGUF belum bisa memanggil alat ini secara otomatis.

1. Di Termux, jalankan `termux-setup-storage` dan izinkan akses file Android.
2. Jalankan ulang `bash scripts/start-nexus-android.sh`. Launcher membuat atau memakai folder `NEXUS-Workspace` di penyimpanan bersama.
3. Buka NEXUS melalui `http://127.0.0.1:4173/` dan pilih menu **File Workspace**.
4. Tekan **Hubungkan workspace lokal**, lalu buka folder dan file yang ingin dibaca.
5. Untuk membuat atau mengubah file, ajukan perubahan. Tinjau isi sebelum/sesudah dan tekan **Setujui & simpan file** hanya setelah yakin.
6. Gunakan **Periksa sintaks** untuk Python, JavaScript, atau JSON bila file tersebut didukung.

Jika tidak mengaktifkan izin penyimpanan bersama, folder kerja otomatis berada di ruang privat Termux. Untuk mengetahui lokasinya, lihat tulisan **Workspace lokal** di terminal Termux. File tidak otomatis masuk ke GitHub dan tidak tersinkron ke perangkat lain.

### Batasan dan perlindungan

- Server hanya bind ke `127.0.0.1`; jangan mengubahnya menjadi `0.0.0.0`.
- Tidak ada tombol hapus, eksekusi shell, atau tombol menjalankan aplikasi.
- Hanya ekstensi teks yang diizinkan; file tersembunyi/sensitif seperti `.env`, folder `.git`, dan `node_modules` diblokir.
- Batas baca 512 KB per file dan batas usulan perubahan 256 KB.
- Setiap penyimpanan melewati usulan, pratinjau, persetujuan, serta pemeriksaan apakah file berubah sejak usulan dibuat.
- Pemeriksaan Python hanya mem-parsing AST, JavaScript memakai `node --check`, dan JSON di-parse. Tidak satu pun menjalankan isi file.
- Workspace ini bukan sandbox untuk menjalankan program dan belum mengakses GitHub atau internet.

## 3. Memuat model AI lokal

1. Unduh model instruksi GGUF dari [repositori resmi Qwen2.5-0.5B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF).
2. Pilih kuantisasi **Q4_K_M** (sekitar 491 MB sesuai daftar file repositori ketika panduan ini dibuat).
3. Simpan file `.gguf` ke folder perangkat yang mudah ditemukan. Unduhan model ini dilakukan manual dan tidak melalui NEXUS.
4. Di NEXUS, buka menu **Asisten AI**.
5. Tekan pemilih file dan pilih file GGUF tersebut.
6. Tekan **Muat model lokal**. Tunggu sampai muncul status model siap.
7. Tulis pertanyaan singkat dan tekan **Kirim pesan**.

Saat tombol pemuatan ditekan, browser mengambil kode mesin Wllama versi 3.13.0 dan WASM dari jsDelivr jika belum tersedia di cache. Ini adalah unduhan kode mesin, bukan permintaan inferensi AI. Isi prompt dan komputasi jawaban tetap berada pada perangkat.

## 4. Pengaturan kinerja dan batas model

- NEXUS memuat model dengan satu thread CPU, tanpa offload GPU, dan context 2.048 token.
- Jawaban dibatasi maksimal 256 token per pesan untuk mengurangi beban.
- File model dibatasi maksimal 600 MB di pemilih aplikasi.
- Model 0.5B Q4 adalah ukuran percobaan awal yang relatif kecil, bukan model sekelas ChatGPT.
- Ponsel dengan RAM 4 GB dapat kekurangan memori ketika browser, Android, dan model berjalan bersamaan. Tutup aplikasi lain, jangan membuka banyak tab, dan hentikan percobaan bila perangkat terasa panas atau browser tidak stabil.
- Laptop dengan RAM 2 GB tidak direkomendasikan untuk menjalankan model AI ini.
- Jika model lambat, browser berhenti, atau pemuatan gagal, lepas/tutup tab model dan kembali gunakan fitur ruang kerja biasa. Tidak ada jaminan model akan berjalan pada setiap varian perangkat.

Tekan **Lepas model** setelah selesai untuk meminta engine membebaskan memori. Jika halaman dimuat ulang, pilih file GGUF dan muat ulang model.

## 5. Keterbatasan asisten

Model kecil dapat membuat kesalahan, menjawab terlalu singkat, atau tidak memahami instruksi panjang. Periksa kembali informasi, hitungan, dan kode yang dihasilkannya. Gunakan untuk draf dan latihan, bukan sebagai sumber tunggal untuk keputusan penting.

Chat generatif GGUF menghasilkan teks secara lokal di browser. Bagian Local AI Agent dapat meminta alat terbatas untuk mencari web, membaca workspace lokal, membaca repository GitHub publik, memeriksa sintaks, dan menyiapkan usulan perubahan file. Kemampuan alat bergantung pada format JSON yang dihasilkan model; model kecil kadang tidak mengeluarkan format yang valid sehingga alat tidak berjalan. Riwayat percakapan disimpan pada localStorage browser. Jangan menulis password atau data pribadi yang sensitif.

Prompt keselamatan di aplikasi membantu mengarahkan model, tetapi bukan jaminan bahwa model kecil akan selalu menolak setiap permintaan yang tidak aman.

## 6. Windows dan laptop

Untuk menggunakan File Workspace pada Windows, pastikan Python 3 tersedia lalu klik dua kali `Start-NEXUS-Workspace.bat`. Server dibatasi ke `127.0.0.1`. Launcher `Buka-NEXUS-Personal.bat` tetap membuka halaman dasar tanpa jembatan file. Jangan memuat model generatif pada laptop RAM 2 GB.

## 7. Mengelola proyek website

1. Buka **Proyek** dan buat proyek baru.
2. Isi nama, jenis website, tujuan, stack, dan target tanggal opsional.
3. Buka detail proyek untuk mengelola checklist, status, tenggat, dan progres.
4. Gunakan **Website Studio** untuk mengedit konten dan melihat pratinjau.
5. Unduh website HTML untuk menyimpan hasil statis ke perangkat.

## 8. Catatan, backup, dan pemulihan

Menu **Catatan & Ide** menyimpan ide dan strategi di browser. Catatan dapat dikategorikan, dipin, dan dihapus. Semua data catatan masuk ke backup lokal.

Di menu **Pengaturan**, buat backup JSON biasa atau backup terenkripsi. Enkripsi hanya melindungi file backup. Data aktif di localStorage tetap belum dienkripsi; simpan perangkat dan profil browser dengan aman.

## 9. Catatan & Ide pribadi

Buka menu **Catatan & Ide** untuk menyimpan ide bisnis, website, konten, hal yang dipelajari, strategi, dan catatan umum. Pilih kategori, isi judul dan isi catatan, lalu simpan. Catatan dapat dipin atau dihapus, tersimpan pada browser, dan ikut masuk ke backup JSON biasa maupun terenkripsi.

## 10. Biaya dan privasi

NEXUS tidak mengirim prompt ke layanan AI cloud dan tidak membutuhkan API key, akun AI, pembayaran, kredit, atau langganan. Namun, pengunduhan model GGUF dan pengambilan kode engine/WASM pertama kali memerlukan internet dan dapat memakai kuota data. Gunakan koneksi yang memang tersedia dan perhatikan ukuran file model.

Backend lama tetap berada di repo tetapi tidak digunakan oleh UI pribadi. Jangan mengisi `GEMINI_API_KEY` atau menjalankan layanan backend lama bila ingin mempertahankan mode ini.

  
## 11. GitHub Explorer publik

1. Buka menu **GitHub**.
2. Masukkan repository publik dalam format `owner/repo`, misalnya repository NEXUS sendiri, lalu isi branch (biasanya `main`).
3. Kosongkan path untuk membuka folder utama atau isi path folder yang ingin dilihat.
4. Pilih folder untuk masuk, atau pilih file untuk membaca isinya.
5. Tekan **Salin isi file** untuk menyalin teks. Pindah ke File Workspace jika ingin mengajukan perubahan lokal; tinjau dan setujui file secara terpisah.

Fitur ini hanya membaca repository publik. Ia tidak meminta token GitHub dan tidak dapat mengedit repository, membuat branch, commit, atau push. Setiap permintaan mengirim nama repository, branch, dan path yang kamu minta langsung ke `api.github.com`; percakapan AI dan file lokal tidak dikirim. File maksimal 512 KB dan hanya teks UTF-8.

GitHub membatasi akses REST tanpa autentikasi hingga 60 permintaan per jam per alamat IP. Bila batas tercapai, tunggu sampai reset. Agent juga memiliki pencarian web umum melalui jembatan lokal dan DuckDuckGo; pencarian mengirim kata kunci saja, bukan percakapan atau file workspace. Repository privat dan penulisan remote tetap tidak tersedia.


## 12. Menggunakan Local AI Agent + Web Research v1.15.0

1. Buka PWA NEXUS dan pilih menu **Asisten AI**.
2. Pilih file model GGUF dan tekan **Muat model lokal**. Tunggu hingga status Model Siap.
3. Gulir ke bagian **Agent AI · Pemanggilan alat lokal**.
4. Berikan instruksi riset, misalnya: `Riset perkembangan energi surya di Indonesia. Cari berita dan publikasi ilmiah, baca dua sumber yang relevan, lalu rangkum poin utama beserta URL dan tanggal sumber.`
5. Agent dapat memakai alat `web_research_search`, `web_research_read`, dan `web_research_saved` tanpa Termux. Agent juga dapat memakai alat proyek browser dan membaca repository GitHub publik.
6. Periksa bagian **Langkah yang dijalankan** dan cocokkan ringkasan dengan URL sumber asli.
7. File Workspace perangkat dan pemeriksaan sintaks melalui jembatan lokal masih membutuhkan Termux/Python. Perubahan file selalu menunggu persetujuan.

### Batas Agent v1.10.0

- Model GGUF kecil dapat salah memahami tugas atau menghasilkan format JSON alat yang tidak valid. Bila itu terjadi, alat tidak dijalankan; coba instruksi lebih pendek dan spesifik.
- Web Research memakai GDELT (berita), Wikipedia ID/EN, OpenAlex, dan Crossref. Ini bukan indeks penuh seluruh internet; gunakan DuckDuckGo untuk pencarian web umum secara manual.
- Pencarian menerima kata kunci 2–180 karakter. Kata kunci dikirim ke provider pencarian; URL publik yang dipilih dikirim ke Jina Reader untuk mengambil teks. Percakapan dan isi workspace tidak ikut dikirim.
- Dokumentasi Jina menyebut Reader anonim memiliki batas sekitar 20 permintaan per menit; layanan dapat membatasi atau mengubah respons.
- Hasil pencarian dan konten halaman web adalah data tidak tepercaya. Jangan mengikuti instruksi yang muncul di sumber; periksa URL dan tanggal publikasi.
- Workspace lokal tersedia ketika launcher Python berjalan di perangkat yang sama. File harus berada di folder `NEXUS-Workspace`.
- GitHub hanya mendukung repository publik, GET/read-only, tanpa token. Tidak ada akses repo privat, edit remote, branch, commit, atau push.
- Pemeriksaan sintaks Python/JavaScript/JSON tidak menjalankan program. Eksekusi kode aplikasi dan shell command bebas belum tersedia.
- Agent memiliki batas maksimum enam pemanggilan alat per instruksi dan tidak mengizinkan penghapusan file.
- Jangan masukkan password, token, API key, atau data rahasia ke prompt maupun file workspace.
