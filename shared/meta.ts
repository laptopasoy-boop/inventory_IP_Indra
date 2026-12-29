export const table: Record<string, string> = {
  account: "bank_accounts",
  model: "iphone_models",
  capacity: "capacities",
  color: "colors",
  type: "iphone_types",
  grade: "unit_grades",
  condition: "conditions",
  supplier: "suppliers",
  customer: "customers",
  location: "storage_locations",
  method: "payment_methods",
  warranty: "warranty_types",
  returnReason: "return_reasons",
  reason: "adjustment_reasons",
  units: "inventory_units",
  movements: "inventory_movements",
  incoming: "stock_in_transactions",
  received: "stock_in_details",
  outgoing: "stock_out_transactions",
  shipped: "stock_out_details",
  sales: "sales",
  sold: "sale_details",
  payments: "payments",
  reservations: "reservations",
  counts: "stock_opname_sessions",
  lines: "stock_opname_details",
  adjustments: "stock_adjustments",
  transfers: "stock_transfers",
  returns: "returns",
  warranties: "warranty_records",
  trades: "trade_in_transactions",
  history: "transaction_logs",
  settings: "app_settings",
  claims: "warranty_claims",
  users: "users",
  audit: "audit_logs",
};
export const masters: Record<string, string> = {
  model: "Model iPhone",
  capacity: "Kapasitas",
  color: "Warna",
  type: "Jenis iPhone",
  condition: "Kondisi",
  supplier: "Supplier",
  account: "Rekening",
  location: "Lokasi",
  method: "Metode pembayaran",
  returnReason: "Alasan retur",
  reason: "Alasan koreksi",
};
export type Row = Record<string, any>;
export const today = () =>
  new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export const days = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export const shortIMEI = (v?: string) => v?.slice(-4) || "";
export const rupiah = (n: number) =>
  "Rp" + Number(n || 0).toLocaleString("id-ID");
export const states = [
  "Available",
  "Transit",
  "Maintenance",
  "SupplierReturn",
  "Archived",
  "Sold",
  "Returned",
  "Damaged",
  "Under Inspection",
];
export const methods = [
  "Tunai",
  "Transfer bank",
  "QRIS",
  "Debit",
  "Kredit",
  "DP",
  "Pelunasan",
  "Tukar tambah",
  "Akulaku PayLater",
];
export const permits = ["operations", "reports", "finance"];
