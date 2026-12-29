# iStore

Aplikasi web pengelolaan iPhone per IMEI untuk satu usaha dengan banyak lokasi. Antarmuka berbahasa Indonesia, nominal integer Rupiah dan tanggal usaha WIB. Proyek ini berdiri sendiri. Gunakan folder `istore` sebagai root di VS Code, Antigravity, GitHub atau konfigurasi build Cloudflare.

## Menjalankan aplikasi

Gunakan Node.js 24 dan npm untuk build dan tes. Jalankan perintah berikut dari root iStore. Pada PowerShell yang membatasi skrip npm, gunakan `npm.cmd`.

```sh
npm ci
npm run setup
npm run dev
```

- Buka [iStore lokal](http://127.0.0.1:8790). Lihat username dan kata sandi acak di `.local/login.json` hanya di komputer sendiri. File ini dan folder state Wrangler diabaikan Git. Jangan unggah, kirim, atau sertakan dalam arsip kode.
- `setup` khusus instalasi baru. Jika sudah pernah diinisialisasi, jalankan `npm run migrate` untuk pembaruan skema lalu `npm run dev`. Untuk membuka hasil build yang sudah ada cukup `npm run serve`.
- Untuk data asli, gunakan database baru dan kredensial baru. Jangan mencampur transaksi usaha dengan demo. Untuk pengembangan frontend, jalankan `npx vite` di terminal kedua bersama Worker lokal. Vite meneruskan /api ke Worker.
- Framework yang digunakan meliputi React 19, TypeScript, Tailwind CSS 4, komponen shadcn/ui yang disesuaikan, Radix UI, Motion, Lucide, Inter, Recharts, Hono, Zod, Cloudflare D1 dan Supabase Storage. Foto lokal memakai emulator R2 selama konfigurasi Supabase tidak diberikan ke Worker.

## Alur operasional

1. Buka Pengaturan untuk identitas toko. Isi model, kapasitas, warna, tipe, grade, kondisi, garansi, lokasi, pemasok dan pelanggan sebelum transaksi. Instalasi baru hanya menyertakan metode pembayaran, akun awal dan profil toko. Buat akun staf dari Pengguna. Aktifkan izin operasi, laporan atau laba sesuai kebutuhan. Admin yang mengedit akun sendiri perlu masuk ulang.
2. Di Barang Masuk, pilih pemasok dan tanggal. Gunakan tombol Unit untuk menambah baris atau unduh template CSV. Gunakan nama master yang aktif. Setiap transaksi menerima 1–50 unit. Setiap IMEI harus berupa teks 15 digit. Saat membuka CSV di Excel, gunakan **Data → Dari Teks/CSV** lalu tetapkan kedua kolom IMEI sebagai **Teks** sebelum memuatnya. Kolom harga, modal dan baterai berisi angka tanpa pemisah ribuan.
3. Cari unit lewat kolom pencarian atas atau Inventory. Klik baris untuk detail, reservasi, penjualan, koreksi atau transfer. Memilih beberapa unit memungkinkan transfer sekaligus. Pemindaian memakai foto kamera saat browser menyediakan BarcodeDetector. Input manual dan pemindai yang bertindak sebagai keyboard tetap bisa digunakan.
4. POS mengurutkan stok tersedia dari yang paling lama. Pilih pelanggan untuk menyertakan pesanannya. Masukkan unit, harga, potongan, biaya dan pembayaran. Kurangi nominal metode pertama sebelum menambahkan metode kedua. Tanpa pembayaran, invoice berstatus belum dibayar. Alur tukar tambah mencatat nilai unit lama sebagai pembayaran dan menunggu inspeksi.
5. Buka Barang Keluar → Invoice & pelunasan. Klik invoice untuk melunasi, mencetak, mengunduh PDF, memproses retur atau melakukan reversal. Invoice final dipertahankan. Retur mengurangi nilai invoice dengan nilai bersih unit setelah alokasi diskon dan biaya. Refund tunai disesuaikan dengan uang yang sudah diterima. Barang retur belum dapat dijual sampai inspeksi disetujui.
6. Buat sesi Stock Opname per lokasi. Tandai unit, masukkan hasil pindai atau simpan draf. Saat finalisasi, unit yang belum ditemukan menjadi kurang. Ajukan Stock Adjustment atas unit terdaftar jika perlu. Petugas pemeriksa tidak langsung mengubah stok. IMEI asing perlu diverifikasi lalu diterima melalui Barang Masuk.
7. Pusat Laporan menampilkan hasil filter, ringkasan, dan ekspor semua halaman. Laporan saldo tersedia menunjukkan kondisi sekarang. Filter tanggal pada inventory menyaring tanggal masuk, bukan rekonstruksi stok pada tanggal lampau. Laporan penjualan menggunakan tanggal invoice dengan koreksi retur terkini. Laporan pembayaran memakai tanggal pembayaran.
8. Gunakan tombol perbarui setelah petugas lain membuat transaksi. Data form dengan versi usang ditolak untuk mencegah perubahan saling menimpa.

## Dokumen

- [Database, API dan aturan transaksi](docs/DATABASE.md)
- [Deploy, cadangan dan pemulihan](docs/DEPLOY.md)

Jalankan `npm test` untuk menguji API dan transaksi di database sementara.
