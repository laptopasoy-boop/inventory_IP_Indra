# Database dan API

## Penyimpanan

Skema berada di `migrations`. Masing-masing tabel usaha memiliki primary key, status, versi, pelaku, timestamp serta payload JSON tervalidasi. Kolom SQLite yang dihasilkan dari JSON dipakai untuk foreign key, tanggal usaha, batas keunikan dan indeks. Waktu audit disimpan UTC. Nama tabel hanya berasal dari daftar tetap `shared/meta.ts`.

| Kelompok | Tabel | Keterkaitan |
| --- | --- | --- |
| Identitas | users, roles, permissions, role_permissions, sessions, login_limits | Peran dasar dan izin staf per akun. Hash token sesi terhubung ke pengguna. |
| Referensi | iphone_models, capacities, colors, iphone_types, conditions, storage_locations, suppliers, bank_accounts, payment_methods, return_reasons, adjustment_reasons | ID stabil. Nonaktifkan pilihan lama untuk mempertahankan relasi. |
| Penerimaan | stock_in_transactions, stock_in_details, inventory_units | ID unik membedakan HP dengan empat digit IMEI yang sama. |
| Penjualan | sales, sale_details, invoice_links, payments, stock_out_transactions, stock_out_details | Harga, modal, IMEI dan nama pelanggan disalin ketika invoice dibuat. Satu baris Sold aktif per unit. |
| Stok | inventory_movements, stock_opname_sessions, stock_opname_details, stock_adjustments, stock_transfers | Status sebelum dan sesudah, lokasi, referensi dan petugas. Detail opname menyimpan hasil hitung per IMEI. |
| Purnajual | returns, warranty_records, warranty_claims, trade_in_transactions | Mengacu ke invoice dan unit terkait. Unit tukar tambah mendapat ID inventory saat diterima. |
| Sistem | audit_logs, transaction_logs, requests, assertions, app_settings | Audit dan riwayat append-only, kontrol transaksi, deduplikasi dan profil toko. |

## Konsistensi

- `worker/store.ts` menyusun semua perubahan menjadi pernyataan SQL terparameterisasi. Untuk data yang dibaca sebelum batch, guard memeriksa ulang ID dan versi di dalam batch. Kegagalan guard menghasilkan pelanggaran CHECK sehingga seluruh batch dibatalkan, termasuk detail, mutasi, audit dan idempotency key. Lihat [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) dan [konkurensi D1](https://developers.cloudflare.com/d1/platform/limits/#concurrency-and-throughput).
- IMEI penuh yang sudah tersimpan tetap unik. IMEI empat digit boleh berulang. ID unit digunakan untuk perpindahan, opname dan penjualan. Barang Keluar menampilkan data sales terkini agar sisa cicilan ikut berubah.
- Rekomendasi FIFO hanya mengatur urutan pilihan. HPP merupakan modal setiap unit yang terjual. Total invoice = subtotal − diskon + biaya. Laba kotor = nilai bersih − HPP. Pembagian nilai bersih menggunakan aritmetika BigInt kumulatif agar jumlah semua baris tepat dalam Rupiah. Refund tidak boleh melebihi nilai unit, jumlah yang dibayar atau membuat saldo terutang negatif.
- Transfer langsung final. Retur pelanggan dapat diarsipkan atau dikembalikan ke stok. Retur supplier mengubah status unit dan mencatat pembayaran masuk dalam batch yang sama. Saldo rekening dihitung dari saldo awal dan mutasi efektif sampai hari ini dalam WIB. Pencairan tertunda memakai tanggal yang disimpan pada pembayaran.
- File dikompresi di browser dan dikirim terpisah melalui Worker ke bucket privat Supabase Storage (emulator R2 untuk lokal) sebelum transaksi D1. File tidak ikut rollback D1. Rencanakan pemeriksaan foto tak terpakai sebelum pembersihan berkala.

## API origin yang sama

Semua mutasi memerlukan header `X-iStore: 1`. Klien juga mengirim `Idempotency-Key` berupa UUID untuk POST /api/command dan menggunakan kembali kunci tersebut ketika mengulangi payload identik yang belum terkonfirmasi. Jangan pakai ulang kunci untuk payload lain.

| Rute | Fungsi |
| --- | --- |
| POST /api/login, POST /api/logout | Login username, password dan remember. Sesi biasa 8 jam, ingat saya 7 hari. |
| GET /api/session, GET /api/sessions, POST /api/sessions/revoke | Identitas, jumlah sesi, keluar dari perangkat lain. |
| GET /api/catalog, GET /api/search?q= | Pilihan master dan pencarian lintas modul. |
| GET /api/dashboard?from=&to= | Agregat periode termasuk stok tersedia saat ini. |
| GET /api/list/:key | Kunci dari shared/reports.ts. Parameter page, size, sort, dir, q, from, to, staff, status dan filter kontekstual. Daftar biasa maksimal 100 baris per halaman. Ekspor 500 per batch. |
| POST /api/command | action serta data form yang divalidasi di worker/inventory.ts dan worker/sales.ts. Sertakan id dan version untuk perubahan rekaman. |
| POST /api/photos, GET /api/photos/:key | Unggah isi biner JPEG, PNG atau WebP sampai 4 MiB dan ambil foto dengan sesi aktif. |
| POST /api/invoice-link/:id, GET /api/invoice/:token | Akses PDF terbatas tujuh hari berdasarkan token acak dan versi invoice. Cron membersihkan PDF kedaluwarsa. |
| POST /api/invoice-export | Pencatatan ekspor atau cetak invoice. |

Aksi meliputi master, settings, user, receive, editReceipt, cancelIn, editUnit, deleteUnit, sell, payment, editPayment, cancelPayment, void, return, supplierReturn, cancelReturn, acceptReturn, claim, acceptTrade, count, adjust, approve, dan transfer. Lihat contoh permintaan di `tests/integration.test.mjs`.

Kata sandi menggunakan PBKDF2-HMAC-SHA256 dengan salt acak. Lokal menggunakan 600.000 iterasi. Produksi menggunakan 100.000 iterasi dan HMAC tambahan dengan ISTORE_PEPPER yang disimpan di luar D1. Cookie HttpOnly, SameSite Strict dan Secure pada HTTPS. Percobaan masuk dibatasi menurut IP dan pasangan IP/username. Hak akses diperiksa kembali di Worker. Izin laba membatasi tampilan profit, sedangkan staf operasional tetap bisa melihat modal dan harga unit. Lihat [panduan penyimpanan kata sandi OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2).
