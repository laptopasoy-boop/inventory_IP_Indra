import { masters, days, today } from "./meta.ts";
export const reportNames: Record<string, string> = {
  units: "Inventory per IMEI",
  overview: "Stock Overview",
  incoming: "Barang masuk",
  outgoing: "Barang keluar",
  sales: "Penjualan",
  payments: "Pembayaran",
  profit: "Laba kotor",
  counts: "Stock Opname",
  lines: "Detail opname",
  adjustments: "Stock Adjustment",
  transfers: "Stock Transfer",
  aging: "Umur stok",
  reservations: "Reservasi",
  returns: "Retur",
  trades: "Tukar tambah",
  warranties: "Garansi",
  claims: "Klaim garansi",
  history: "Riwayat transaksi",
  movements: "Pergerakan stok",
  cancelled: "Pembatalan transaksi",
  customer: "Pelanggan",
  supplier: "Pemasok",
  users: "Pengguna",
  audit: "Audit log",
  ...Object.fromEntries(
    Object.entries(masters)
      .filter(([k]) => !["customer", "supplier"].includes(k))
      .map(([k, v]) => [k, "Master · " + v]),
  ),
};
export const labels: Record<string, string> = {
  ...masters,
  id: "Nomor",
  name: "Nama",
  date: "Tanggal",
  note: "Catatan",
  phone: "Telepon",
  address: "Alamat",
  serial: "Nomor seri",
  imei: "IMEI 1",
  imei2: "IMEI 2",
  battery: "Baterai (%)",
  cost: "Modal",
  recommended: "Harga acuan",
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
  age: "Umur (hari)",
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
  accessories: "Kelengkapan",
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
  reservation: "Reservasi",
  trade: "Tukar tambah",
  lastDate: "Pergerakan terakhir",
  before: "Sebelum",
  after: "Sesudah",
  items: "Daftar unit",
};
export const columns: Record<string, string> = {
  units:
    "model imei capacity color type battery location status recommended cost date imei2 supplier condition grade serial warranty accessories note id createdBy",
  overview:
    "model imei capacity color type supplier location age cost status id",
  aging: "imei model capacity date age location cost status",
  incoming: "id date supplier quantity amount status createdBy items note",
  outgoing: "id date customerName quantity total status createdBy items note",
  sales:
    "id date customerName total paid balance status createdBy subtotal discount fees cost profit items phone note",
  payments: "id date sale customer method amount status createdBy",
  profit: "id date customerName total cost profit status createdBy",
  counts:
    "id date location quantity actual missing extra status createdBy note",
  lines:
    "session date location model imei expected actual difference status createdBy note",
  adjustments:
    "id date imei previous target reason status createdBy reviewer note",
  transfers: "id date imei model location destination status createdBy note",
  reservations: "id date imei customer until status createdBy note",
  returns:
    "id date sale imei customer returnReason condition refund status createdBy note",
  trades: "id date sale customer model imei condition value status createdBy",
  warranties: "sale customer imei model warranty date end status createdBy",
  claims: "id date sale customer unit note createdBy",
  history: "id createdAt action ref amount createdBy",
  movements:
    "date imei model ref action previous status from location createdBy note",
  cancelled: "id cancelDate action amount createdBy note",
  customer: "name phone address status createdAt note id",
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
  "cost recommended price amount fees discount total subtotal profit paid balance refund value net".split(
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
  sell: "Penjualan",
  receive: "Penerimaan",
  return: "Retur",
  payment: "Pembayaran",
  transfer: "Transfer",
  reserve: "Reservasi",
  release: "Lepas reservasi",
  editUnit: "Edit unit",
  deleteUnit: "Batalkan unit",
  void: "Batalkan invoice",
  cancelIn: "Batalkan penerimaan",
  count: "Opname",
  approve: "Tinjau koreksi",
  adjust: "Ajukan koreksi",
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
  Available: "Tersedia",
  Reserved: "Dipesan",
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
