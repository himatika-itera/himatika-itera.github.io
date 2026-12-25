# Templat surat HIMATIKA (LaTeX)

Isi: `himatika-surat.cls` (kelas), `surat.tex` (contoh), `assets/` (logo, watermark), `surat.pdf` (hasil kompilasi contoh).

## Memakai di Overleaf
1. Overleaf → New Project → Upload Project → pilih zip ini. Compiler: **pdfLaTeX**.
2. Edit `surat.tex` (atau salin menjadi surat baru). Jangan hapus `\documentclass{himatika-surat}` dan folder `assets/`.
3. Penanda nomor: tulis `\nomorsurat{{{NOMOR SURAT}}}`. Di portal, unggah **hanya berkas .tex**; setelah disetujui, penanda diganti nomor. Unduh .tex bernomor, timpa berkas di Overleaf, lalu compile → PDF.

## Perintah
`\kopsurat` kop · `\nomorsurat{}` `\lampiran{}` `\hal{}` `\tanggalsurat{}` lalu `\identitassurat` · `\begin{kepada}…\end{kepada}` · `\ttd{Jabatan}{Nama}{NIM}` · `\ttdberdua{J1}{N1}{NIM1}{J2}{N2}{NIM2}`.

## Garis warna bawah halaman
Biru, merah, kuning (kiri → kanan) di tepi bawah setiap halaman. Ubah di awal dokumen: `\himatikastripecolors{1F4E9E}{D62839}{F9C80E}` (kode HEX tanpa #).

## Sertifikat banyak nomor
Cukup 1 penanda `{{NOMOR SURAT}}` di dalam `\begin{document}`; portal menggandakan isi dokumen (dipisah `\clearpage`) sebanyak jumlah nomor.

## Perintah tambahan (dipakai menu Buat Surat)
`\judulsurat{}` `\subjudul{}` `\nomorjudul{}` · `\begin{daftarkv}[1cm]\kv{label}{isi}\end{daftarkv}` · `\begin{butir}{Menimbang}\bt{...}\end{butir}` · `\diktum{KESATU}{...}` · `\tabelsurat{|c|X|}{...}` · `\baristtd{\ttdkolx{Jabatan,}{Nama}{NIM}}{...}` · `\kotasurat{}` · `\tglttd{}` · `\materai`.
