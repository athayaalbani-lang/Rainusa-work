# Rainusa Studio Dokumen

Aplikasi desktop Windows untuk membuat invoice dan surat penawaran. Ekstrak ZIP sekali ke folder tetap, lalu buka **Rainusa Studio Dokumen.exe** di dalamnya. Simpan seluruh isi folder bersama agar aplikasi bisa langsung berjalan saat dibuka. Untuk akses cepat, buat pintasan ke file EXE tersebut.

1. Layar pembuka beralih otomatis ke beranda. Klik **Lewati** untuk langsung masuk. Template resmi memakai kop dan tanda tangan bawaan. Profil berlaku untuk format lama.
2. Pilih jenis dokumen di halaman **Template**. Klik **Lihat contoh** untuk memperbesar lembar contoh. Tekan **Esc** untuk kembali. Klik tombol oranye untuk membuat draf kosong dari template yang dipilih. Aplikasi menyimpan isian secara otomatis.
3. Klik **Word** untuk DOCX atau **Simpan PDF** untuk PDF Letter. Pilih nama dan folder tujuan di dialog Windows.
4. Gunakan **Ekspor cadangan** dan **Impor cadangan** untuk memindahkan dokumen antarperangkat atau dari versi awal berbasis browser. Impor menambahkan salinan dokumen dan mengisi profil bila masih memakai pengaturan bawaan.

Di beranda, klik lembar invoice untuk membuat tagihan, klip untuk memilih template, atau folder untuk membuka dokumen tersimpan. Seret objek untuk menggesernya. Pintasan di kanan bawah membuka dokumen terakhir yang diperbarui.

Di **Dokumen**, pilih status, ketik nomor atau penerima, dan pilih jenis surat untuk mempersempit hasil. Klik satu kali untuk melihat pratinjau. Klik dua kali atau pilih **Edit** untuk membuka editor.

Di **Pengaturan**, perubahan pada **Profil** dan **Penandatangan** langsung terlihat di contoh surat. **Simpan profil** menyimpan kedua bagian sekaligus. Klik **Batalkan perubahan** untuk memulihkan isian terakhir yang tersimpan. Menu **Cadangan** memakai data yang sudah disimpan.

## Sinkronisasi dokumen

Buka **Dokumen** untuk melihat draf dan dokumen siap dari perangkat yang terhubung ke server yang sama. Klik status di bawah judul untuk menyinkronkan sekarang. Aplikasi juga memeriksa perubahan saat dibuka, setelah penyuntingan, dan setiap 15 detik. Perubahan offline tetap ada di perangkat. Bila dua perangkat mengedit satu dokumen secara bersamaan, periksa salinan draf tanpa nomor. Menghapus sebuah dokumen juga menghapusnya di perangkat lain setelah sinkronisasi.

File PDF dan Word, profil, dan pengaturan nomor tetap lokal. Lihat [panduan API dan migrasi](backend/README.md) untuk konfigurasi koneksi.

## Pengembangan

Siapkan Node.js 22.12 atau lebih baru dan Python. Berkas resmi bersifat internal. Gunakan pasangan PDF referensi Rainusa yang sesuai di luar repositori. Periksa hasil pengosongan setiap bidang sebelum membagikan aplikasi. Jangan unggah PDF, SVG hasil konversi, atau paket aplikasi bertanda tangan ke repositori publik.

```powershell
python -m pip install pymupdf
python prepare.py "lokasi/penawaran.pdf" "lokasi/invoice.pdf"
npm ci
npm start
npm run build:win
```

Hasil build Windows 64-bit berada di `dist/win-unpacked/`. Untuk distribusi, kemas seluruh folder menjadi ZIP. Build saat ini tanpa tanda tangan digital.

## Nomor dan tanggal

Draf baru, duplikat, dan Invoice dari Penawaran memakai tanggal lokal perangkat. Nomor otomatis mengikuti pola Q1/RNI/IV/2026 atau 001/RNI/IV/2026. Bulan Romawi dan tahun mengikuti perubahan tanggal sampai nomor diedit manual.

Urutan Penawaran dan Invoice terpisah dan terus naik pada perangkat ini, termasuk saat tahun berganti. Draf yang dihapus tidak membebaskan nomor. Buka **Pengaturan → Nomor**. Masukkan nomor terakhir perusahaan untuk setiap jenis dokumen, misalnya Q35 dan 025 atau nomor lengkap. Pratinjau menunjukkan urutan berikutnya sesuai tanggal perangkat. Klik **Simpan nomor**. Mengatur angka yang lebih rendah akan memundurkan urutan. Aplikasi melewati angka yang sudah dipakai dokumen tersimpan. Nomor lama tidak berubah. Impor cadangan dapat menaikkan urutan. Periksa nomor sebelum mengirim dokumen karena tiap perangkat memiliki urutan sendiri.

## Membuat Invoice dari Penawaran

Buka Penawaran atau pilih Penawaran di menu Dokumen, lalu klik **Buat Invoice**. Setiap klik membuat draf Invoice baru dengan nama penerima, perusahaan, program, jumlah, dan harga satuan dari Penawaran. Perubahan di Invoice tidak mengubah Penawaran. Periksa nomor dan tanggal Invoice di tab Detail, lalu periksa tab Rincian sebelum ekspor. Diskon dan pajak dari format lama tidak ikut disalin.

## Program dan harga

Di tab **Program** pada Surat Penawaran atau **Rincian** pada Invoice, pilih nama pelatihan dari daftar atau pilih **Custom** untuk mengetik sendiri. Daftar di renderer/programs.js disalin dari [silabus Rainusa](https://rainusa.net/silabus) dan bisa dipakai tanpa internet. Perubahan situs perlu disalin ulang ke daftar lokal.

Untuk penawaran, memilih program mengisi durasi dan jam pelatihan (WIB) jika tercantum di silabus. Keduanya dapat diedit dan disimpan dalam draf. Memilih program lain mengganti kedua isian sesuai silabus atau mengosongkannya jika belum tersedia. Untuk Custom, isi keduanya secara manual.

Harga satuan pada penawaran dan invoice mengikuti tarif per paket dari silabus saat program dipilih. Harga bisa diedit dan tersimpan di draf. Memilih program lain mengganti harga atau mengosongkannya jika tarif belum tersedia. Untuk Custom, isi harga secara manual. Kolom harga sudah memiliki awalan Rp. Ketik angka tanpa titik atau tempel nominal seperti Rp 3.500.000. Pemisah ribuan muncul saat keluar dari kolom.

## Format resmi

Template memakai koordinat Letter 612 × 792 pt. Skrip prepare.py menghapus data transaksi dari kedua referensi dan menghasilkan tiga latar SVG. renderer/letter.js mengatur isian, perhitungan, dan posisi teks. Setiap item memiliki baris sendiri. Penawaran memakai halaman lanjutan setelah dua program. Tabel peserta dimulai dengan dua baris dan berlanjut ke halaman baru setelah delapan peserta. Invoice memuat delapan item per halaman. Total seluruh item dan tanda tangan ada di halaman terakhir Invoice. Isian kosong tampil sebagai tanda hubung. Ubah isi di aplikasi sebelum mengekspor. Word memakai gambar halaman untuk menjaga posisi elemen.

Profil dan draf disimpan di data aplikasi Windows untuk akun yang sedang aktif. Cadangan JSON dapat berisi data internal perusahaan. Simpan cadangan di lokasi yang sesuai.

## Identitas visual

Logo dan ikon Rainusa berasal dari header, footer, dan favicon [situs resmi PT Rainusa Indonesia](https://rainusa.co.id/). Logo, ikon, dan font Overpass disertakan secara lokal agar aplikasi tetap berjalan offline. Lisensi font tersedia di `renderer/assets/Overpass-OFL.txt`.
