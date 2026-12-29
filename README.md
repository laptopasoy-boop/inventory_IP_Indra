# iStore

Aplikasi web pengelolaan iPhone per unit untuk satu usaha dengan banyak lokasi. Antarmuka berbahasa Indonesia, nominal integer Rupiah dan tanggal usaha WIB. Proyek ini berdiri sendiri. Gunakan folder `istore` sebagai root di VS Code, Antigravity, GitHub atau konfigurasi build Cloudflare.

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

1. Lengkapi identitas toko di Pengaturan. Tambahkan rekening bank beserta saldo awal di Rekening & Kas. Atur tujuan dan jeda pencairan pada Metode pembayaran. Kas tunai, kondisi Baru dan Bekas, serta Akulaku PayLater tersedia setelah inisialisasi.
2. Di Barang Masuk, isi model dan warna. Admin dapat mengetik lalu menambah pilihan baru dari dropdown. Empat digit terakhir IMEI bersifat opsional dan dapat sama pada beberapa HP. Periksa ID unit saat memilih. Tanpa tanggal, status awal OTW. Ketika unit tiba, ubah status dan tanggal melalui Inventory. Jika Siap jual atau Maintenance dipilih tanpa tanggal, aplikasi memakai hari ini dalam WIB.
3. Buka Point of Sale atau Barang Keluar → Penjualan baru. Isi tanggal jual, nama pelanggan, nomor WhatsApp dan unit. Sesuaikan harga jual dan pilih tanggal berakhir garansi untuk setiap unit yang mendapatkannya. Garansi berlaku hingga akhir tanggal tersebut. Riwayat tetap ada di arsip.
4. Pada tukar tambah, isi HP lama dan nilainya. Selisih yang dibayar toko mengurangi rekening sumber. Terima HP setelah pemeriksaan di Tukar Tambah. Pilih nilai nol bila tidak ada potongan.
5. Gunakan Pembayaran untuk mencatat uang yang diterima atau pembiayaan yang disetujui. Jika kurang, lihat Barang Keluar → Sisa tagihan lalu pilih invoice untuk menambah cicilan. Metode +1 berarti dana dihitung masuk sehari setelah tanggal pembayaran. Saldo dihitung dari transaksi yang tercatat, tanpa akses langsung ke bank atau penyedia pembiayaan.
6. Pilih invoice untuk mencetak, mengunduh atau membuka WhatsApp dengan pesan dan tautan PDF. Periksa nomor sebelum mengirim. Pemegang tautan dapat mengakses PDF selama tujuh hari atau sampai invoice berubah.
7. Retur pelanggan disimpan di arsip. Admin memilih apakah unit kembali ke inventory, masuk maintenance atau tetap di arsip. Retur supplier mengeluarkan unit dari stok dan mencatat dana kembali pada rekening tujuan.
8. Pusat Laporan menyediakan filter tanggal awal dan akhir serta PDF dan CSV. Untuk koreksi transaksi, gunakan edit atau pembatalan dari detail. Rekaman audit tetap disimpan. Harga dan rincian unit pada invoice final dikoreksi melalui pembatalan dan input ulang jika belum ada retur atau penerimaan tukar tambah.

## Dokumen

- [Database, API dan aturan transaksi](docs/DATABASE.md)
- [Deploy, cadangan dan pemulihan](docs/DEPLOY.md)

Jalankan `npm test` untuk menguji API dan transaksi di database sementara.
