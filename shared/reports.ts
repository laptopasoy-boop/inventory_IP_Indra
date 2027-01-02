import { masters, days, today } from "./meta.ts";
export const reportNames: Record<string, string> = {
  units: "Stok Unit",
  account: "Kas & Rekening",
  overview: "Ringkasan Stok",
  incoming: "Barang Masuk",
  outgoing: "Barang Keluar",
  sales: "Penjualan",
  payments: "Pembayaran",
  profit: "Laba Kotor",
  counts: "Cek Fisik Stok",
  lines: "Hasil Cek per IMEI",
  adjustments: "Ubah Status Unit",
  transfers: "Pindah Gudang",
  returns: "Pengembalian (Retur)",
  trades: "Tukar Tambah",
  warranties: "Garansi Unit",
  claims: "Klaim Garansi",
  history: "Catatan Aktivitas",
  movements: "Riwayat Keluar-Masuk Stok",
  cancelled: "Transaksi Dibatalkan",
  supplier: "Supplier",
  users: "Pengguna",
  audit: "Riwayat Audit",
  ...Object.fromEntries(
    Object.entries(masters)
      .filter(([k]) => !["account", "customer", "supplier"].includes(k))
      .map(([k, v]) => [k, "Master · " + v]),
  ),
};
export const labels: Record<string, string> = {
  ...masters,
  opening: "Saldo awal",
  bankBalance: "Saldo saat ini",
  pending: "Belum cair",
  delay: "Jeda cair (hari)",
  settles: "Tanggal cair",
  direction: "Asal retur",
  tradeValue: "Nilai HP lama",
  payout: "Toko membayar",
  tradeModel: "HP tukar tambah",
  stage: "Status unit",
  id: "Nomor",
  name: "Nama",
  due: "Jatuh tempo",
  date: "Tanggal",
  note: "Catatan",
  phone: "Telepon",
  address: "Alamat",
  serial: "Nomor seri",
  imei: "IMEI 1",
  imei2: "IMEI 2",
  battery: "Baterai (%)",
  baseCost: "Modal awal",
  extraCost: "Biaya tak terduga",
  extraCostNote: "Rincian biaya tak terduga",
  cost: "Total modal",
  recommended: "Harga katalog",
  price: "Harga jual",
  fees: "Biaya tambahan",
  discount: "Diskon",
  unit: "Unit",
  status: "Status",
  amount: "Nominal",
  quantity: "Unit",
  actual: "Fisik",
  expected: "Sistem",
  difference: "Selisih",
  missing: "Kurang",
  extra: "Lebih",
  total: "Total",
  subtotal: "Subtotal",
  profit: "Laba kotor",
  paid: "Dibayar",
  balance: "Sisa",
  until: "Batas pesanan",
  end: "Garansi hingga",
  createdBy: "Petugas",
  createdAt: "Waktu (UTC)",
  updatedAt: "Diperbarui",
  ref: "Referensi",
  module: "Modul",
  action: "Aktivitas",
  target: "Sesudah",
  previous: "Sebelum",
  destination: "Tujuan",
  from: "Asal",
  role: "Peran",
  username: "Username",
  refund: "Refund",
  value: "Nilai tukar",
  sale: "Invoice",
  receipt: "Penerimaan",
  session: "Sesi",
  duration: "Durasi (hari)",
  customerName: "Pelanggan",
  reviewer: "Pemeriksa",
  photo: "Foto",
  inspection: "Hasil inspeksi",
  line: "Baris",
  net: "Nilai bersih",
  group: "Grup",
  sessionStatus: "Status sesi",
  cancelDate: "Tanggal batal",
  cancelNote: "Alasan batal",
  record: "Garansi",
  returned: "Diretur",
  trade: "Tukar tambah",
  lastDate: "Pergerakan terakhir",
  before: "Sebelum",
  after: "Sesudah",
  items: "Daftar unit",
};
export const columns: Record<string, string> = {
  units:
    "date model imei color capacity status recommended cost battery condition type location supplier serial note id createdBy",
  overview:
    "date model imei color capacity supplier location cost recommended status id",
  incoming: "date id supplier quantity amount status createdBy items note",
  outgoing:
    "date id customerName quantity total paid balance status due phone items note",
  sales:
    "date id customerName total paid balance status due phone profit cost quantity discount fees tradeValue payout items note createdBy",
  payments:
    "date sale customerName method account amount settles status supplier note ref createdBy",
  account: "name bankBalance pending opening status note",
  method: "name delay account status note",
  profit: "date id customerName total cost profit status createdBy",
  counts:
    "id date location quantity actual missing extra status createdBy note",
  lines:
    "session date location model imei expected actual difference status createdBy note",
  adjustments:
    "id date imei previous target reason status createdBy reviewer note",
  transfers: "id date imei model location destination status createdBy note",
  returns:
    "date direction imei model customerName supplier refund status account sale note target",
  trades: "date sale customerName model imei value payout status account note",
  warranties: "date end customerName model imei status sale phone createdBy",
  claims: "date sale customerName imei status note createdBy",
  history: "id createdAt action ref amount createdBy",
  movements:
    "date imei model ref action previous status from location createdBy note",
  cancelled: "id cancelDate action amount createdBy note",
  supplier: "name phone address status createdAt note id",
  users: "name username role status createdAt id",
  audit: "id createdAt createdBy module action ref before after",
  received: "receipt date model imei cost status",
  sold: "sale date model imei price cost status",
  shipped: "sale date model imei price status",
};
export const fields = (k: string) =>
  (
    columns[k] ||
    "name status createdAt note id" + (k === "warranty" ? " duration" : "")
  ).split(" ");
export const monetary =
  "baseCost extraCost cost recommended price amount fees discount total subtotal profit paid balance refund value net tradeValue payout opening bankBalance pending".split(
    " ",
  );
export const periods = [
  "Semua tanggal",
  "Hari ini",
  "Kemarin",
  "Minggu ini",
  "Bulan ini",
  "Tahun ini",
  "Kustom",
];
export function period(n: number) {
  const d = today(),
    y = days(d, -1);
  return n === 1
    ? [d, d]
    : n === 2
      ? [y, y]
      : n === 3
        ? [days(d, -((new Date(d).getUTCDay() + 6) % 7)), d]
        : n === 4
          ? [d.slice(0, 7) + "-01", d]
          : n === 5
            ? [d.slice(0, 4) + "-01-01", d]
            : ["", ""];
}
export const adminReports = ["users", "audit", "historyAdmin"];
export const actions: Record<string, string> = {
  supplierReturn: "Retur ke supplier",
  editReturn: "Edit retur",
  cancelReturn: "Batalkan retur",
  editPayment: "Edit pembayaran",
  cancelPayment: "Batalkan pembayaran",
  editWarranty: "Edit garansi",
  editSale: "Edit invoice",
  editTrade: "Edit unit tukar tambah",
  editClaim: "Ubah klaim",
  cancelClaim: "Batalkan klaim",
  sell: "Penjualan",
  receive: "Penerimaan",
  return: "Retur",
  payment: "Pembayaran",
  transfer: "Transfer",
  editUnit: "Edit unit",
  deleteUnit: "Batalkan unit",
  void: "Batalkan invoice",
  cancelIn: "Batalkan penerimaan",
  count: "Cek fisik stok",
  deleteCount: "Hapus cek fisik",
  purgeRecord: "Hapus permanen",
  approve: "Persetujuan ubah status",
  adjust: "Ubah status unit",
  acceptReturn: "Inspeksi retur",
  acceptTrade: "Terima tukar tambah",
  master: "Ubah master",
  login: "Masuk",
  logout: "Keluar",
  user: "Pengguna",
  settings: "Pengaturan",
  claim: "Klaim garansi",
  editReceipt: "Edit penerimaan",
  export: "Ekspor",
  login_failed: "Gagal masuk",
  revoke: "Akhiri sesi lain",
};
export const statuses: Record<string, string> = {
  "Under Inspection": "Diperiksa",
  Available: "Siap jual",
  Transit: "Dalam Perjalanan",
  Maintenance: "Perbaikan",
  SupplierReturn: "Retur supplier",
  Archived: "Diarsipkan",
  Scheduled: "Menunggu cair",
  Sold: "Terjual",
  Damaged: "Rusak",
  Returned: "Diretur",
  Pending: "Menunggu",
  Cancelled: "Dibatalkan",
  Paid: "Lunas",
  Unpaid: "Belum dibayar",
  Partial: "Sebagian",
  Refunded: "Dikembalikan",
  Approved: "Disetujui",
  Rejected: "Ditolak",
  Active: "Aktif",
  Inactive: "Nonaktif",
  Expired: "Berakhir",
  Fulfilled: "Selesai",
  Deleted: "Dibatalkan",
};

export const reports: Record<string, string> = {
  units: "Stok & harga katalog",
  incoming: "Penerimaan barang",
  sales: "Penjualan, laba & cicilan",
  payments: "Pembayaran & pencairan",
  returns: "Retur pelanggan & supplier",
  warranties: "Garansi & masa berlaku",
  trades: "Tukar tambah",
  movements: "Pergerakan stok",
  lines: "Hasil opname",
};
export const dateLabel = (k: string) =>
  ["units", "incoming", "received", "overview"].includes(k)
    ? "Tanggal masuk"
    : ["outgoing", "sales", "sold", "shipped", "profit"].includes(k)
      ? "Tanggal keluar"
      : "Tanggal";
