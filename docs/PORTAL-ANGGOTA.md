# Portal Anggota HIMATIKA — Rilis 1 & 2

Rilis 1 berisi: tombol **Login** di navigasi publik, login anggota, level akses **PERM1/PERM2/PERM3**, **AD/ART** (editor blok bergaya pasal), dan **Kalender Program Kerja**.
**Rilis 2** menambah Layanan Order Nomor Surat (lihat bagian di bawah). Rilis 3 (Uang Kas) menyusul; Kas dan Pembuatan Surat tampil sebagai "Segera hadir".

## Cara kerja login
Sama dengan admin: Firebase **Email/Password** → ID token → Apps Script memverifikasi → token aplikasi **berjenis `portal`**.
Token portal tidak berlaku di aksi admin, dan token admin tidak berlaku di aksi portal. Level (PERM) dibaca server dari sheet `PORTAL_USERS` (cache 60 detik), tidak pernah dari browser.

## Langkah pemasangan
1. Salin **semua** file `.gs` terbaru ke Apps Script (ada file baru `Portal.gs`; `Config.gs`, `Code.gs`, `Token.gs`, `Util.gs`, `Setup.gs` berubah).
2. Jalankan `setupSheets()`. Sheet baru dibuat otomatis: `PORTAL_USERS`, `PORTAL_OPTIONS`, `PORTAL_SETTINGS`, `AD_ART`, `KALENDER` (kolom tanggal diformat teks). Opsi Kode Tujuan (A/B/C) dan Jenis Surat (SU/SPm/SRT) diisi otomatis.
3. Isi sheet **PORTAL_USERS** (satu baris per anggota yang boleh login):

| email | nama | perm | departemen | status | uid | last_login |
|---|---|---|---|---|---|---|
| ketum@itera.ac.id | Nama | PERM1 | | | | |
| sekdep@itera.ac.id | Nama | PERM2 | PSDM | | | |
| anggota@itera.ac.id | Nama | PERM3 | | | | |

   - `perm`: `PERM1` (Admin, Ketua Umum, Sekjen, Sekretaris, Bendahara), `PERM2` (Sekretaris Departemen), `PERM3` (Anggota).
   - `departemen` wajib untuk PERM2 dan sebaiknya sama dengan **Kode** departemen di Pengaturan Portal.
   - `status`: kosong/`ACTIVE` = aktif; isi `NONAKTIF` untuk mencabut akses. Kolom `uid` dan `last_login` diisi sistem — jangan diisi manual.
4. Buat akun login tiap anggota di **Firebase Console → Authentication → Users → Add user** (email + kata sandi), email harus sama dengan di `PORTAL_USERS`. Sign-up mandiri tetap harus dimatikan.
5. **Deploy → Manage deployments → Edit → New version** (URL Web App tidak berubah).
6. Unggah folder `portal/`, `assets/` (termasuk `portal.css` dan `assets/js/portal/`) dan berkas lain yang berubah ke GitHub Pages.
7. Login sebagai PERM1 → **Pengaturan**: isi nama kabinet dan daftar **Departemen** (kode singkat + nama lengkap).

## Aturan penting
- **Periode** = tahun berjalan (Januari–Desember). Bisa dipaksa lewat Pengaturan → Tahun periode.
- **AD/ART**: struktur Bab → Pasal → Ayat → Poin; nomor dihitung otomatis. Disimpan polos (tanpa HTML). Penyimpanan memakai versi: bila dua pengurus mengedit bersamaan, penyimpan kedua mendapat pesan konflik. Riwayat versi: pakai *File → Riwayat versi* di Google Sheets (sheet `AD_ART`).
- **Kalender**: PERM2 mengajukan (departemen diambil dari `PORTAL_USERS`, tidak bisa dipalsukan, tanggal tidak boleh di masa lalu, maks. 60 hari, maks. 20 pengajuan tertunda). PERM1 menyetujui/menolak (alasan wajib), mengubah, menghapus, atau membuat agenda langsung. Tanggal bentrok dengan agenda disetujui → peringatan, PERM1 boleh "tetap setujui". PERM3 hanya melihat yang disetujui.
- Sheet `BERITA`, `ANGGOTA`, `STRUKTUR` tidak disentuh.

## Pengujian
`node apps-script/test/run.js` (187), `node test/portal.test.js` (18), `node test/frontend.test.js` (32), `node test/admin.test.js` (29).

---

# Rilis 2 — Layanan Order Nomor Surat

## Alur
1. **PERM2** (atau PERM1) menekan *Ajukan nomor surat*: unggah dokumen `.docx` (maks. 2 MB) + isi Tujuan Surat, Kode Tujuan (dropdown), Jenis Surat (dropdown), Perihal. Departemen PERM2 otomatis dari `PORTAL_USERS`.
2. **PERM1** melihat pengajuan → *Setujui* (nomor otomatis; boleh isi nomor urut manual) atau *Tolak* (alasan wajib).
3. Saat disetujui, server menulis nomor pada tulisan **"Nomor Surat:"** di dokumen, menyimpan salinan bernomor di Drive, dan mencatat nomor ke sheet **NOMOR_SURAT**. Pemohon mengunduh *surat bernomor* dari portal.

Dokumen **wajib memuat tulisan "Nomor Surat:"** (atau "Nomor:"). Bila tidak ada, unggahan ditolak dengan pesan jelas. Jika setelah titik dua ada titik-titik/garis/placeholder berkurung (`[isi nomor]`), isinya diganti; jika ada teks lain di baris yang sama, teks itu dipertahankan setelah nomor. Teks yang terpecah di beberapa "run" Word ditangani.

## Format nomor
Default mengikuti format himpunan: `{kode}.{urut}/{jenis}/{kode_tujuan}/{departemen}/HIMATIKA-ITERA/{bulan}/{tahun}` → mis. `02.001/SU/A/MB/HIMATIKA-ITERA/IV/2026`.

| Bagian | Arti | Sumber |
|---|---|---|
| `{kode}` = 02 | Kode angka jenis surat | Opsi Jenis Surat (SK 01 … SPeng 15) |
| `{urut}` = 001 | Nomor surat keluar | otomatis (database NOMOR_SURAT) |
| `{jenis}` = SU | Singkatan surat | dropdown Jenis Surat |
| `{kode_tujuan}` = A | A internal Matematika ITERA, B internal kampus, C eksternal kampus | dropdown |
| `{departemen}` = MB | Departemen / kegiatan | dropdown (PERM2: dari akun) |
| `HIMATIKA-ITERA` | Nama lembaga | teks tetap pada format |
| `{bulan}` = IV | Bulan terbit, angka romawi | otomatis (tanggal persetujuan) |
| `{tahun}` = 2026 | Tahun terbit | otomatis |

Tulisan "No." pada contoh dianggap label; yang ditulis ke dokumen hanya nomornya (ditaruh setelah "Nomor Surat:"). Bila ingin "No." ikut, ubah format menjadi `No.{kode}.{urut}/…`. `{kabinet}` juga tersedia bila diperlukan.
Format, digit urut (default 3), dan cakupan urutan diatur di **Pengaturan → Nomor Surat**:
- *Per jenis surat per tahun* (default): tiap jenis mulai 001 setiap tahun. *Per tahun*: semua jenis berbagi satu urutan. *Satu urutan terus-menerus*: tidak reset.

Opsi bawaan terisi otomatis oleh `setupSheets()` (sekali): 3 kode tujuan, **15 jenis surat beserta kode angkanya**, dan daftar departemen/kegiatan (BP, BUMH, Int, Eks, PSDA, ILPROF, KOMINFO, MB, Dies-Natalis, Efro, Ing, LKMM, Lustrum). Ubahan Anda tidak ditimpa. Departemen pada `PORTAL_USERS` dicocokkan tanpa membedakan huruf besar/kecil.
Jika sebelumnya Anda sudah menyimpan format nomor di Pengaturan, kosongkan lalu simpan agar memakai format baru.

## Template database nomor (sheet `NOMOR_SURAT`)
Dibuat otomatis oleh `setupSheets()`. Kolom: `id` (kunci unik `scope:urut`), `scope`, `urut`, `nomor_surat`, `jenis_surat`, `kode_tujuan`, `departemen`, `kabinet`, `tahun`, `tujuan`, `perihal`, `tanggal`, `order_id`, `diberikan_oleh`, `sumber` (`SISTEM`/`MANUAL`).
Urutan berikutnya = nomor urut terbesar pada cakupan yang sama + 1, dihitung di dalam kunci penulisan sehingga **tidak mungkin ganda**.
**Melanjutkan nomor lama:** di portal → Nomor Surat → *Database Nomor* → *Catat nomor manual* untuk nomor terakhir tiap jenis. Contoh: SU terakhir tahun ini 012 → catat urut 12; pengajuan berikutnya otomatis 013. (Bisa juga mengisi nomor urut manual saat menyetujui.)
Sheet `SURAT_ORDER` menyimpan pengajuan beserta ID file di Drive.

## Pemasangan Rilis 2
1. Salin semua `.gs` terbaru (file baru **`Surat.gs`**; `Config.gs`, `Code.gs`, `Portal.gs`, `Integration.gs` berubah) → jalankan `setupSheets()` → *New version* Web App.
2. Unggah ulang `assets/`, `portal/` (ada `surat.html`) ke GitHub Pages.
3. **Uji penyuntingan docx di Apps Script asli** (penting, karena tidak bisa diuji di luar Google): unggah satu contoh surat himpunan ke Drive, salin ID file dari URL, jalankan `cekEditTex('ID_FILE')` di editor Apps Script, lalu buka file `TES-hasil-edit.docx` di folder *Surat (Privat)* dan pastikan nomor tertulis dan tata letak utuh. Beri tahu saya hasilnya bila ada format yang tidak cocok.
4. Login PERM1 → Pengaturan → isi nama kabinet (wajib bila format memuat `{kabinet}`) dan periksa format nomor.

## Buat Surat (semua PERM)

Menu **Buat Surat** (`portal/buat-surat.html`) berisi 14 jenis surat: Undangan, Permohonan Pemateri dan Peminjaman, Surat Keputusan (Menimbang/Mengingat/Memutuskan, jumlah butir bebas, lampiran daftar nama), Pemberitahuan, Peminjaman, Pernyataan (opsi meterai), Mandat, Tugas, Keterangan, Rekomendasi, Balasan, Perintah Perjalanan, Perjanjian Kerja (pasal bebas), dan Pengantar.
- Isi formulir → pratinjau langsung di kanan. Isian tersimpan otomatis di browser (tidak dikirim ke server). Teks mendukung `**tebal**` dan `//miring//`.
- **Unduh .tex**: memakai kelas `himatika-surat` (templat-surat/) dan memuat penanda `{{NOMOR SURAT}}`; unggah di menu Nomor Surat (PERM1/PERM2) untuk memberi nomor, lalu kompilasi di Overleaf.
- **Unduh PDF**: mencetak pratinjau dari browser (pilih "Simpan sebagai PDF", matikan "Header dan footer"). PDF ini dibuat dari render HTML yang meniru templat, bukan hasil kompilasi LaTeX; untuk hasil identik 100% kompilasi .tex di Overleaf.
- Menambah/mengubah jenis surat: edit `assets/js/portal/surat-model.js` (definisi + isi bawaan); format LaTeX ada di `templat-surat/himatika-surat.cls`. Uji kompilasi semua templat: `node test/surat-tex.test.js` (butuh pdflatex).

## Migrasi ke LaTeX (.tex)

Pengajuan nomor surat kini **hanya menerima berkas `.tex`** (maks. 1 MB). Templat resmi ada di `templat-surat/` (unduh dari form pengajuan: `himatika-templat-surat.zip`, impor ke Overleaf, compiler pdfLaTeX).
- Penanda nomor: `{{NOMOR SURAT}}` (huruf besar/kecil dan spasi longgar; baris yang dikomentari `%` diabaikan). Contoh: `\nomorsurat{{{NOMOR SURAT}}}`.
- Setelah disetujui, server mengganti penanda dengan nomor (karakter khusus LaTeX di-escape) dan menyimpan `.tex` hasil. Unduh, timpa berkas di Overleaf, compile menjadi PDF.
- Banyak nomor: 1 penanda → isi antara `\begin{document}` dan `\end{document}` digandakan N kali (`\clearpage`); atau tepat N penanda → diisi berurutan.
- Keamanan: berkas harus teks UTF-8; perintah `\write18`, `\openout`, `\immediate\write`, `\input{|…}` ditolak.
- Pengajuan lama berformat .docx tidak bisa disetujui lagi (tolak, minta ajukan ulang).
- Server tidak mengompilasi LaTeX (Apps Script/GitHub Pages tidak bisa); PDF dibuat di Overleaf.

## Setujui Semua & banyak nomor dalam 1 dokumen (sertifikat)

**Setujui Semua** (PERM1): tombol di tab Pengajuan. Semua pengajuan yang menunggu disetujui berurutan menurut waktu pengajuan; nomor langsung terbit. Diproses per kelompok (maks. 10 per panggilan) dan diulang otomatis sampai habis. Pengajuan yang gagal (mis. kode jenis kosong) tetap "Menunggu" dan dilaporkan di akhir.

**Banyak nomor**: di form pengajuan, geser slider "Jumlah nomor" (1–150). (Lihat bagian LaTeX di atas untuk aturan berkas .tex.) Dahulu .docx boleh:
- memuat **1** tulisan `Nomor Surat:` → halaman templat digandakan sebanyak jumlah nomor (1 nomor per halaman), atau
- memuat **tepat sebanyak jumlah nomor** tulisan `Nomor Surat:` → diisi berurutan.
Jumlah lain ditolak saat pengajuan. Saat disetujui, blok nomor berurutan dicatat di `NOMOR_SURAT`; file hasil bernama `<nomor-pertama>_<N>-nomor.docx`.

**Pemasangan**: ganti file Apps Script Config.gs, Database.gs, Code.gs, Surat.gs, Integration.gs, jalankan `setupSheets()` (menambah kolom `jumlah` dan `nomor_akhir` di SURAT_ORDER), lalu **Deploy → versi baru**. Uji dulu dengan satu dokumen sertifikat sungguhan.

## Keamanan
- File surat hanya di folder Drive **privat** (tidak pernah dibagikan); diunduh lewat Apps Script setelah cek izin (PERM1 semua; PERM2 hanya miliknya).
- ZIP diperiksa dari *central directory* sebelum dibuka (batas 500 bagian, 40 MB terbuka) — anti zip-bomb; hanya `.docx` ≤ 2 MB.
- Nomor di-escape saat ditulis ke XML (tidak bisa menyisipkan tag); isi sel yang berawalan `= + - @` dinetralkan.
- PERM3 tidak punya akses sama sekali ke layanan ini.

## Batasan yang perlu diketahui
- Penyuntingan hanya pada isi utama dokumen (`word/document.xml`), bukan header/footer, dan tidak menyentuh kolom form/content control khusus. Jika nomor surat Anda ada di header, beri tahu saya.
- Dokumen asli tidak diubah; hasil disimpan sebagai file baru.
