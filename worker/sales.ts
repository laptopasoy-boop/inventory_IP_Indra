import { z } from "zod";
import { days, today, type Row } from "../shared/meta";
import { paymentState, totals } from "../shared/money";
import {
  Tx,
  ensure,
  date,
  id,
  imei,
  name,
  text,
  money,
  uid,
  unitSchema,
  Problem,
} from "./store";
const payment = z.object({ method: id, amount: money.positive() });
const saleSchema = z.object({
  customer: id,
  date,
  note: text,
  fees: money.default(0),
  discount: money.default(0),
  items: z
    .array(z.object({ unit: id, price: money.positive() }))
    .min(1)
    .max(30),
  payments: z.array(payment).max(20),
  trade: z
    .object({
      model: id,
      condition: id,
      imei,
      value: money.positive(),
      note: text,
    })
    .optional(),
});
async function pay(
  tx: Tx,
  rows: z.infer<typeof payment>[],
  sale: string,
  day: string,
  customer: string,
  ref: string,
) {
  for (const row of rows) {
    await tx.active("method", row.method);
    ensure(
      row.method !== "payment_methods-7",
      "Masukkan nilai tukar tambah lewat detail unit lama.",
    );
    tx.put("payments", uid("pay"), "Paid", {
      ...row,
      sale,
      customer,
      date: day,
      ref,
    });
  }
}
async function checkout(tx: Tx, p: Row) {
  const d = saleSchema.parse(p),
    customer = await tx.active("customer", d.customer),
    key = uid("inv");
  ensure(
    new Set(d.items.map((x) => x.unit)).size === d.items.length,
    "Unit sudah ada di keranjang.",
  );
  const items = [];
  for (const item of d.items) {
    const u = await tx.get("units", item.unit);
    if (u.status === "Reserved") {
      const r = await tx.get("reservations", u.reservation);
      ensure(
        r.status === "Reserved" &&
          r.customer === d.customer &&
          r.until >= today(),
        "Unit dipesan pelanggan lain atau reservasi kedaluwarsa.",
        409,
      );
      tx.put("reservations", r.id, "Fulfilled", { ...r, sale: key }, r);
    } else ensure(u.status === "Available", "Stok sudah tidak tersedia.", 409);
    const warranty = await tx.get("warranty", u.warranty);
    items.push({
      ...item,
      cost: u.cost,
      model: u.model,
      type: u.type,
      location: u.location,
      capacity: u.capacity,
      color: u.color,
      imei: u.imei,
      imei2: u.imei2,
      supplier: u.supplier,
      warranty: u.warranty,
      end: days(d.date, warranty.duration || 0),
      label:
        (await tx.get("model", u.model)).name +
        " " +
        (await tx.get("capacity", u.capacity)).name,
    });
  }
  const { portions, ...summary } = totals(items, d.discount, d.fees);
  const paid = d.payments.reduce((s, i) => s + i.amount, d.trade?.value || 0);
  ensure(paid <= summary.total, "Pembayaran melebihi total.");
  const lines = items.map((x, i) => ({
    ...x,
    net: portions[i],
    line: uid("sl"),
  }));
  const trade = d.trade ? uid("ti") : null;
  const data = {
    ...summary,
    customer: d.customer,
    customerName: customer.name,
    phone: customer.phone,
    items: lines,
    quantity: items.length,
    fees: d.fees,
    discount: d.discount,
    date: d.date,
    note: d.note,
    paid,
    balance: summary.total - paid,
    refund: 0,
    trade,
  };
  tx.put("sales", key, paymentState(paid, summary.total), data);
  tx.put("outgoing", key, "Final", { ...data, sale: key });
  for (const item of lines) {
    const line = { ...item, date: d.date, sale: key, customer: d.customer };
    tx.put("sold", item.line, "Sold", line);
    tx.put("shipped", item.line, "Sold", line);
    tx.move(await tx.get("units", item.unit), "Sold", key, d.date, {
      sale: key,
      reservation: null,
    });
    if (item.end > d.date) tx.put("warranties", item.line, "Active", line);
  }
  await pay(tx, d.payments, key, d.date, d.customer, key);
  if (d.trade && trade) {
    await tx.active("model", d.trade.model);
    await tx.active("condition", d.trade.condition);
    await tx.active("method", "payment_methods-7");
    tx.guard(
      "SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM inventory_units WHERE imei=? OR imei2=?)",
      d.trade.imei,
      d.trade.imei,
    );
    tx.put("trades", trade, "Under Inspection", {
      ...d.trade,
      customer: d.customer,
      date: d.date,
      sale: key,
    });
    tx.put("payments", trade, "Paid", {
      sale: key,
      customer: d.customer,
      date: d.date,
      amount: d.trade.value,
      method: "payment_methods-7",
    });
  }
  return { id: key, amount: summary.total };
}
async function undoLine(tx: Tx, item: Row, s: Row, status: string) {
  const detail = await tx.get("sold", item.line);
  ensure(detail.status === "Sold", "Unit sudah diretur atau dibatalkan.");
  tx.put("sold", item.line, status, detail, detail);
  const out = await tx.get("shipped", item.line);
  tx.put("shipped", item.line, status, out, out);
  if (item.end > s.date) {
    const w = await tx.get("warranties", item.line);
    tx.put("warranties", w.id, "Cancelled", w, w);
  }
  const u = await tx.get("units", item.unit);
  ensure(
    u.status === "Sold" && u.sale === s.id,
    "Unit tidak cocok dengan invoice.",
  );
  return u;
}
export async function sales(tx: Tx, p: Row): Promise<Row> {
  const a = tx.action;
  if (a === "sell") return checkout(tx, p);
  if (a === "claim") {
    const w = await tx.get("warranties", p.id, p.version),
      key = uid("cl");
    ensure(w.status === "Active" && w.end >= today(), "Garansi tidak aktif.");
    tx.put("claims", key, "Final", {
      record: w.id,
      sale: w.sale,
      customer: w.customer,
      unit: w.unit,
      date: today(),
      note: name.parse(p.note),
    });
    return { id: key };
  }
  if (a === "acceptTrade") {
    const t = await tx.get("trades", p.id, p.version);
    ensure(t.status === "Under Inspection", "Trade-in sudah diproses.");
    const d = unitSchema.parse({
      ...p,
      model: t.model,
      imei: t.imei,
      cost: t.value,
    });
    await tx.validateUnit(d);
    await tx.active("supplier", p.supplier);
    const unit = uid("ip");
    tx.move(
      { ...d, id: unit, supplier: p.supplier, date: today(), trade: t.id },
      "Available",
      t.id,
      today(),
      {},
      d.note,
      true,
    );
    tx.put(
      "trades",
      t.id,
      "Approved",
      { ...t, unit, reviewer: tx.actor.id },
      t,
    );
    return { id: unit };
  }
  if (a === "acceptReturn") {
    const r = await tx.get("returns", p.id, p.version),
      u = await tx.get("units", r.unit);
    ensure(
      r.status === "Pending" && u.status === "Returned",
      "Retur sudah diproses.",
    );
    const status = z
      .enum(["Available", "Damaged", "Under Inspection"])
      .parse(p.target);
    tx.move(
      u,
      status,
      r.id,
      today(),
      { sale: null, condition: r.condition },
      name.parse(p.note),
    );
    tx.put(
      "returns",
      r.id,
      "Approved",
      { ...r, target: status, inspection: p.note, reviewer: tx.actor.id },
      r,
    );
    return { id: r.id };
  }
  if (!["payment", "void", "return"].includes(a))
    throw new Problem("Aksi tidak dikenal.");
  const s = await tx.get("sales", p.id, p.version);
  ensure(
    !["Cancelled", "Refunded"].includes(s.status),
    "Invoice sudah ditutup.",
  );
  const key = uid("ref");
  if (a === "payment") {
    const d = payment.parse(p),
      day = date.parse(p.date);
    ensure(
      day >= s.date && d.amount <= s.balance,
      "Tanggal atau nominal pelunasan tidak sesuai.",
    );
    await pay(tx, [d], s.id, day, s.customer, key);
    const paid = s.paid + d.amount;
    tx.put(
      "sales",
      s.id,
      paymentState(paid, s.total),
      { ...s, paid, balance: s.total - paid },
      s,
    );
    return { id: s.id, amount: d.amount };
  }
  const note = name.parse(p.note),
    day = today();
  if (a === "void") {
    ensure(!s.returned, "Invoice dengan retur tidak bisa dibatalkan.");
    if (s.trade) {
      const t = await tx.get("trades", s.trade);
      ensure(
        t.status === "Under Inspection",
        "Unit tukar tambah telah diterima.",
      );
      tx.put("trades", t.id, "Cancelled", t, t);
    }
    for (const item of s.items)
      tx.move(
        await undoLine(tx, item, s, "Cancelled"),
        "Available",
        s.id,
        day,
        { sale: null },
        note,
      );
    const out = await tx.get("outgoing", s.id);
    tx.put("outgoing", s.id, "Cancelled", { ...out, cancelDate: day }, out);
    for (const row of (
      await tx.q("SELECT id FROM payments WHERE sale_id=?", s.id).all<Row>()
    ).results) {
      const pay = await tx.get("payments", row.id);
      tx.put("payments", row.id, "Cancelled", { ...pay, cancelDate: day }, pay);
    }
    tx.put(
      "sales",
      s.id,
      "Cancelled",
      { ...s, cancelDate: day, cancelNote: note, balance: 0 },
      s,
    );
    return { id: s.id, amount: -s.total, note };
  }
  const item = s.items.find((x: Row) => x.unit === p.unit);
  ensure(item, "Unit tidak ada di invoice.");
  await tx.active("returnReason", p.returnReason);
  await tx.active("condition", p.condition);
  const refund = money.parse(p.refund);
  ensure(
    refund <= Math.min(item.net, s.paid),
    "Refund melebihi pembayaran atau nilai unit.",
  );
  const total = s.total - item.net,
    paid = s.paid - refund;
  ensure(
    paid <= total,
    "Refund minimal sebesar selisih uang yang sudah dibayar dan tagihan baru.",
  );
  tx.move(
    await undoLine(tx, item, s, "Returned"),
    "Returned",
    key,
    day,
    {},
    note,
  );
  const returned = (s.returned || 0) + 1;
  const cost = s.cost - item.cost;
  tx.put(
    "sales",
    s.id,
    returned === s.quantity ? "Refunded" : paymentState(paid, total),
    {
      ...s,
      returned,
      total,
      cost,
      profit: total - cost,
      paid,
      refund: s.refund + refund,
      balance: total - paid,
      items: s.items.map((v: Row) =>
        v.unit === p.unit ? { ...v, returned: true } : v,
      ),
    },
    s,
  );
  tx.put("returns", key, "Pending", {
    ...item,
    customer: s.customer,
    sale: s.id,
    date: day,
    note,
    condition: p.condition,
    returnReason: p.returnReason,
    refund,
  });
  if (refund)
    tx.put("payments", key, "Refunded", {
      customer: s.customer,
      sale: s.id,
      date: day,
      amount: -refund,
      ref: key,
    });
  return { id: key, amount: -refund };
}
