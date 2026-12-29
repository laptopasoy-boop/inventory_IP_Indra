# Deployment dan pemulihan

## Cloudflare Workers, D1 dan Supabase Storage

Aplikasi dan API berjalan di Worker yang sama. Stok, transaksi dan sesi berada di D1. Foto produksi berada di bucket privat Supabase. Workflow GitHub menjalankan build dan tes tanpa publikasi otomatis.

1. Jalankan `npm ci` dengan Node 24. Gunakan `npx wrangler login` dan periksa akun dengan `npx wrangler whoami`. Tentukan CLOUDFLARE_ACCOUNT_ID untuk akun tujuan.
2. Siapkan bucket Supabase privat khusus foto. Batasi ukuran hingga 4 MiB dan gunakan tipe image/jpeg, image/png dan image/webp. Jangan berikan izin baca atau tulis anonim. Simpan SUPABASE_URL, SUPABASE_BUCKET, SUPABASE_SECRET_KEY dan ISTORE_PEPPER dalam `.local/worker-secrets.env`. Buat ISTORE_PEPPER dari 32 byte acak dalam format heksadesimal huruf kecil. Simpan cadangan rahasia ini terpisah dari D1 dan gunakan nilai yang sama saat inisialisasi dan deploy. Mengganti nilainya memerlukan reset kata sandi seluruh pengguna. Gunakan URL HTTPS proyek Supabase. Wrangler mengunggah seluruh isi file ini sebagai secret Worker. Simpan token Cloudflare dan kredensial admin secara terpisah. Jangan gunakan awalan VITE_ untuk rahasia.
3. Untuk instalasi baru buat database dengan `npx wrangler d1 create istore-db`. Salin `wrangler.jsonc` ke `wrangler.production.jsonc` di root. Masukkan database_id, sesuaikan nama Worker dan database, lalu hapus bagian r2_buckets dari salinan produksi. Pertahankan binding DB. File produksi diabaikan Git.
4. Uji paket dan periksa migrasi sebelum menjalankannya. Berikan ISTORE_ADMIN dan ISTORE_PASSWORD melalui lingkungan proses untuk inisialisasi pertama. Pilih kata sandi unik 12 sampai 128 karakter. Skrip init menulis hash ke .local/init.sql. Jangan jalankan init ulang pada database yang sudah terisi.

```sh
npm run build
npm test
npx wrangler deploy --dry-run --config wrangler.production.jsonc
npx wrangler d1 migrations apply DB --remote --config wrangler.production.jsonc
node --env-file=.local/worker-secrets.env scripts/init.mjs --remote
```

5. Hapus variabel inisialisasi dari lingkungan proses. Jalankan `npm run deploy` untuk publikasi. Uji login, akses staf, unggah dan baca foto, batas CPU, Cron dan HTTPS sebelum menggunakan data usaha. Perubahan penyimpanan tidak memindahkan foto lama secara otomatis.

## Backup lokal

Hentikan Worker lokal lebih dulu agar file tidak sedang berubah. Jalankan `npm run backup`. Snapshot state Wrangler v3, termasuk D1 dan R2, beserta manifest SHA-256 disimpan di .local/backups. Salin secara terenkripsi ke lokasi aman. Snapshot berisi data sensitif termasuk data pelanggan, hash dan sesi. Skrip lokal mengharapkan struktur Wrangler v3.

Untuk mencoba pemulihan, jalankan `npm run restore -- NOMOR_SNAPSHOT`. Skrip memeriksa manifest, menolak direktori yang sudah ada, lalu membuat salinan di .local/restore-NOMOR_SNAPSHOT. Jalankan perintah Wrangler yang ditampilkan menggunakan port terpisah. Periksa jumlah data, login dan pratinjau foto. Backup tidak berisi .local/login.json. Simpan kredensial pemilik secara terpisah.

## Cadangan produksi

Gunakan [ekspor D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/) atau [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) sesuai retensi paket. Contoh ekspor dan uji impor ke database pemulihan yang baru dibuat dan kosong diberikan di bawah. Simpan hasil ekspor di penyimpanan terenkripsi. Pastikan target impor benar-benar terpisah.

```sh
npx wrangler d1 export istore-db --remote --output=.local/istore-backup.sql
npx wrangler d1 create istore-recovery
npx wrangler d1 execute istore-recovery --remote --file=.local/istore-backup.sql
```

Cadangkan bucket privat Supabase secara terpisah. Pertahankan nama objek photo-* dan catat waktu snapshot. Simpan cadangan secara terenkripsi. Uji pemulihan database dan foto bersamaan di lingkungan terpisah, lalu cabut sesi hasil salinan.
