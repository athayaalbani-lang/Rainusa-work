# API dokumen Rainusa

Backend Laravel 12 ini menyimpan isi dokumen yang dapat diedit dalam tabel MySQL `documents`. Kolom `id` mengidentifikasi dokumen, `revision` mendeteksi perubahan bersamaan, dan `payload` berisi data dokumen. Nilai null menandai penghapusan agar perangkat yang masih offline juga mengetahuinya saat tersambung kembali.

## Menyiapkan server

Gunakan PHP 8.2 atau lebih baru dengan PDO MySQL, Composer, MySQL, dan database khusus. Jalankan dari direktori backend.

```sh
composer install --no-dev --optimize-autoloader
cp .env.example .env
php artisan key:generate
php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
```

Simpan hasil perintah terakhir sebagai RAINUSA_SYNC_TOKEN di .env. Isi DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD dan APP_URL. Gunakan APP_DEBUG=false. Simpan token, .env, salinan database, dan connection.json di luar Git.

Untuk instalasi kosong jalankan `php artisan migrate --force`. Untuk pengembangan lokal jalankan `php artisan serve --host=127.0.0.1 --port=18765`. Port ini hanya melayani laptop sendiri.

## Koneksi EXE

Buat berkas `%APPDATA%\Rainusa Studio Dokumen\connection.json` pada akun Windows yang memakai aplikasi. Contoh untuk hosting

```json
{
  "url": "https://api.example.com/api/sync",
  "token": "GANTI_DENGAN_TOKEN_SERVER"
}
```

URL HTTP hanya diterima untuk 127.0.0.1. Pada laptop pengembangan ini saja, konfigurasi lokal juga memiliki properti localWork yang menunjuk ke folder work. EXE dapat menjalankan MySQL port 3317 dan PHP pada port 18765 bila keduanya belum berjalan. Untuk hosting hapus localWork. Perubahan koneksi dibaca saat sinkronisasi berikutnya.

## Migrasi data ke hosting

1. Pastikan hosting mendukung Laravel 12, PHP dan MySQL. Arahkan document root subdomain HTTPS ke direktori public. Aktifkan penerusan header Authorization. Pasang dependensi dengan Composer dan siapkan .env khusus produksi dengan APP_ENV=production.
2. Tunggu semua aplikasi menampilkan status tersinkron, tutup aplikasi lalu buat salinan database lengkap dengan mysqldump --single-transaction. Simpan dengan aman. Pemindahan harus mempertahankan ID, revisi, dan entri penghapusan.
3. Pulihkan salinan ke database kosong di hosting. Jalankan `php artisan migrate --force` dan `php artisan config:cache`. Cocokkan jumlah dokumen aktif sebelum mengalihkan perangkat. Pertahankan salinan asal hingga pemeriksaan selesai.
4. Ganti URL dan token setiap perangkat. Uji pembuatan, pembukaan, perubahan, dan penghapusan dokumen uji antarperangkat. Mengimpor cadangan JSON memberi ID baru dan bisa menggandakan dokumen.
5. Token saat ini memberi akses baca, ubah, dan hapus untuk satu tim. Bagikan hanya melalui jalur internal kepada pengguna berwenang. Siapkan akses per akun sebelum penggunaan dengan kewenangan berbeda. Nomor otomatis masih dialokasikan oleh perangkat, sehingga pembuatan bersamaan bisa menghasilkan nomor yang sama.

## Pengujian

Jalankan `composer install` lalu `php artisan test` di lingkungan pengembangan. Tes memakai SQLite dalam memori. Untuk tes integrasi MySQL gunakan database uji terpisah atau DB_PREFIX khusus uji. Endpoint POST /api/sync menerima token Bearer, peta known berisi revisi per ID, serta maksimal 50 changes berisi id, revision, dan payload. Respons memuat accepted dan updates.
