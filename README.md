# Rainusa Studio Dokumen

Aplikasi desktop Windows untuk membuat invoice, surat penawaran, surat jalan, dan surat umum. Ekstrak ZIP sekali ke folder tetap, lalu buka **Rainusa Studio Dokumen.exe** di dalamnya. Simpan seluruh isi folder bersama agar aplikasi bisa langsung berjalan saat dibuka. Untuk akses cepat, buat pintasan ke file EXE tersebut.

1. Layar pembuka beralih otomatis ke beranda. Klik **Lewati** untuk langsung masuk. Klik tombol pengaturan di kanan atas, isi identitas perusahaan, lalu klik **Simpan profil**.
2. Pilih jenis dokumen di halaman **Template**. Klik **Lihat contoh** untuk memperbesar lembar contoh. Tekan **Esc** untuk kembali. Klik tombol oranye untuk membuat draf kosong dari template yang dipilih. Aplikasi menyimpan isian secara otomatis.
3. Klik **Word** untuk DOCX atau **Simpan PDF** untuk PDF A4. Pilih nama dan folder tujuan di dialog Windows.
4. Gunakan **Ekspor cadangan** dan **Impor cadangan** untuk memindahkan dokumen antarperangkat atau dari versi awal berbasis browser. Impor menambahkan salinan dokumen dan mengisi profil bila masih memakai pengaturan bawaan.

Di beranda, klik lembar invoice untuk membuat tagihan, klip untuk memilih template, atau folder untuk membuka dokumen tersimpan. Seret objek untuk menggesernya. Pintasan di kanan bawah membuka dokumen terakhir yang diperbarui.

Di **Dokumen**, pilih status, ketik nomor atau penerima, dan pilih jenis surat untuk mempersempit hasil. Klik satu kali untuk melihat pratinjau. Klik dua kali atau pilih **Edit** untuk membuka editor.

Di **Pengaturan**, perubahan pada **Profil** dan **Penandatangan** langsung terlihat di contoh surat. **Simpan profil** menyimpan kedua bagian sekaligus. Klik **Batalkan perubahan** untuk memulihkan isian terakhir yang tersimpan. Menu **Cadangan** memakai data yang sudah disimpan.

## Pengembangan

Jalankan perintah ini di Windows dengan Node.js 22.12 atau lebih baru.

```powershell
npm ci
npm start
npm run build:win
```

Hasil build Windows 64-bit berada di `dist/win-unpacked/`. Untuk distribusi, kemas seluruh folder menjadi ZIP. Build saat ini tanpa tanda tangan digital.

## Menyesuaikan format resmi

- `renderer/templates.js` menentukan jenis dokumen, daftar isian, dan struktur konten untuk semua keluaran.
- Fungsi `preview` di `renderer/app.js` serta aturan `.paper` dan `@media print` di `renderer/style.css` mengatur tampilan pratinjau dan PDF.
- Fungsi `buildWord` di `renderer/word.js` mengatur dokumen Word. Periksa kop, margin, tabel, dan tanda tangan pada kedua jenis file setelah templat resmi diterapkan.

Profil dan draf disimpan di data aplikasi Windows untuk akun yang sedang aktif. Cadangan JSON dapat berisi data internal perusahaan. Simpan cadangan di lokasi yang sesuai.

## Identitas visual

Logo dan ikon Rainusa berasal dari header, footer, dan favicon [situs resmi PT Rainusa Indonesia](https://rainusa.co.id/). Logo, ikon, dan font Overpass disertakan secara lokal agar aplikasi tetap berjalan offline. Lisensi font tersedia di `renderer/assets/Overpass-OFL.txt`.
