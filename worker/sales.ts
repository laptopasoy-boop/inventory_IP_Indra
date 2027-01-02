import { z } from "zod";
import { table, days, today, type Row } from "../shared/meta";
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
const payment = z.object({
  method: id,
  amount: money.positive(),
  account: id.optional(),
  delay: z.number().int().min(0).max(365).optional(),
});
const buyer = z.object({
  customerName: name,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{8,24}$/, "Periksa nomor telepon")
    .refine(
      (v) => /^\d{8,15}$/.test(v.replace(/\D/g, "")),
      "Periksa nomor telepon",
    ),
});
const accountId = id.default("bank_accounts-0");
const warrantyEnd = z.iso.date().optional();
const saleSchema = z.object({
  ...buyer.shape,
  date,
  due: z.iso.date().optional(),
  note: text,
  fees: money.default(0),
  discount: money.default(0),
  items: z
    .array(
      z.object({
        unit: id,
        price: money.positive(),
        end: warrantyEnd,
        version: z.number().int().optional(),
      }),
    )
    .min(1)
    .max(30),
  payments: z.array(payment).max(20),
  trade: z
    .object({
      model: id,
      condition: id.nullish(),
      imei: imei.nullish(),
      account: id.optional(),
      value: money.default(0),
      note: text,
    })
    .optional(),
});
async function pay(
  tx: Tx,
  rows: z.infer<typeof payment>[],
  sale: string,
  day: string,
  customerName: string,
  ref: string,
) {
  for (const row of rows) {
    const method = await tx.active("method", row.method),
      account = accountId.parse(row.account || method.account),
      delay = row.delay ?? method.delay ?? 0;
    await tx.active("account", account);
    ensure(
      row.method !== "payment_methods-7",
      "Masukkan nilai tukar tambah lewat detail unit lama.",
    );
    tx.put("payments", uid("pay"), "Paid", {
      ...row,
      sale,
      customerName,
      account,
      delay,
      settles: days(day, delay),
      date: day,
      ref,
    });
  }
}
async function checkout(tx: Tx, p: Row) {
  const d = saleSchema.parse(p),
    key = uid("inv");
  ensure(!d.due || d.due >= d.date, "Jatuh tempo sebelum tanggal penjualan.");
  ensure(
    new Set(d.items.map((x) => x.unit)).size === d.items.length,
    "Unit sudah ada di keranjang.",
  );
  const items = [];
  for (const item of d.items) {
    const u = await tx.get("units", item.unit, item.version);
    ensure(u.status === "Available", "Stok sudah tidak tersedia.", 409);
    ensure(
      !item.end || item.end >= d.date,
      "Garansi berakhir sebelum tanggal jual.",
    );
    items.push({
      ...item,
      cost: u.cost,
      model: u.model,
      type: u.type,
      condition: u.condition,
      location: u.location,
      capacity: u.capacity,
      color: u.color,
      imei: u.imei,
      imei2: u.imei2,
      supplier: u.supplier,
      recommended: u.recommended,
      label:
        (await tx.get("model", u.model)).name +
        " " +
        (u.capacity ? (await tx.get("capacity", u.capacity)).name : ""),
    });
  }
  const { portions, ...summary } = totals(items, d.discount, d.fees);
  const tradeValue = d.trade?.value || 0,
    payout = Math.max(0, tradeValue - summary.total);
  const paid = d.payments.reduce((s, i) => s + i.amount, tradeValue - payout);
  ensure(paid <= summary.total, "Pembayaran melebihi total.");
  const lines = items.map((x, i) => ({
    ...x,
    net: portions[i],
    line: uid("sl"),
  }));
  const trade = d.trade ? uid("ti") : null;
  const data = {
    ...summary,
    customerName: d.customerName,
    phone: d.phone,
    tradeValue,
    payout,
    tradeModel: d.trade?.model,
    items: lines,
    quantity: items.length,
    fees: d.fees,
    discount: d.discount,
    date: d.date,
    note: d.note,
    paid,
    balance: summary.total - paid,
    due: summary.total > paid ? d.due : undefined,
    refund: 0,
    trade,
  };
  tx.put("sales", key, paymentState(paid, summary.total), data);
  tx.put("outgoing", key, "Final", { ...data, sale: key });
  for (const item of lines) {
    const line = {
      ...item,
      date: d.date,
      sale: key,
      customerName: d.customerName,
      phone: d.phone,
    };
    tx.put("sold", item.line, "Sold", line);
    tx.put("shipped", item.line, "Sold", line);
    tx.move(await tx.get("units", item.unit), "Sold", key, d.date, {
      sale: key,
    });
    if (item.end) tx.put("warranties", item.line, "Active", line);
  }
  await pay(tx, d.payments, key, d.date, d.customerName, key);
  if (d.trade && trade) {
    await tx.active("model", d.trade.model);
    if (d.trade.condition) await tx.active("condition", d.trade.condition);
    await tx.active("method", "payment_methods-7");
    if (d.trade.imei?.length === 15)
      tx.guard(
        "SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM inventory_units WHERE imei=? OR imei2=?)",
        d.trade.imei,
        d.trade.imei,
      );
    const base = { sale: key, customerName: d.customerName, date: d.date };
    tx.put("trades", trade, "Under Inspection", {
      ...d.trade,
      ...base,
      payout,
    });
    if (tradeValue)
      tx.put("payments", trade, "Paid", {
        ...base,
        amount: tradeValue,
        method: "payment_methods-7",
      });
    if (payout) {
      const account = id.parse(d.trade.account);
      await tx.active("account", account);
      tx.put("payments", uid("pay"), "Paid", {
        ...base,
        amount: -payout,
        account,
        note: "Selisih tukar tambah",
        settles: d.date,
      });
    }
  }
  return { id: key, amount: summary.total };
}
async function undoLine(tx: Tx, item: Row, s: Row, status: string) {
  const detail = await tx.get("sold", item.line);
  ensure(detail.status === "Sold", "Unit sudah diretur atau dibatalkan.");
  tx.put("sold", item.line, status, detail, detail);
  const out = await tx.get("shipped", item.line);
  tx.put("shipped", item.line, status, out, out);
  if (
    item.end &&
    (await tx
      .q("SELECT id FROM warranty_records WHERE id=?", item.line)
      .first())
  ) {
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
  if (a === "supplierReturn") {
    const day = date.parse(p.date),
      note = name.parse(p.note),
      u = await tx.get("units", p.unit, p.unitVersion);
    ensure(
      [
        "Available",
        "Maintenance",
        "Damaged",
        "Under Inspection",
        "Transit",
      ].includes(u.status),
      "Unit tidak bisa diretur.",
    );
    const supplier = id.parse(p.supplier || u.supplier),
      account = accountId.parse(p.account),
      refund = money.parse(p.refund),
      key = uid("ret");
    await tx.active("supplier", supplier);
    if (refund) await tx.active("account", account);
    tx.move(u, "SupplierReturn", key, day, {}, note);
    tx.put("returns", key, "Archived", {
      direction: "Supplier",
      supplier,
      account,
      refund,
      date: day,
      note,
      unit: u.id,
      imei: u.imei,
      model: u.model,
      previous: u.status,
      previousDate: u.lastDate,
    });
    if (refund)
      tx.put("payments", key, "Paid", {
        supplier,
        account,
        amount: refund,
        ref: key,
        date: day,
        settles: day,
        note: "Retur supplier",
      });
    return { id: key, amount: refund };
  }
  if (a === "cancelReturn" || a === "editReturn") {
    const r = await tx.get("returns", p.id, p.version);
    ensure(r.status !== "Cancelled", "Retur sudah dibatalkan.");
    const note = name.parse(p.note);
    if (a === "editReturn") {
      const account = r.refund
        ? accountId.parse(p.account || r.account)
        : r.account;
      if (r.refund) {
        await tx.active("account", account);
        const payment = await tx.get("payments", r.id);
        tx.put(
          "payments",
          payment.id,
          payment.status,
          { ...payment, account },
          payment,
        );
      }
      tx.put("returns", r.id, r.status, { ...r, note, account }, r);
      return { id: r.id };
    }
    const u = await tx.get("units", r.unit);
    if (r.direction === "Supplier") {
      ensure(u.status === "SupplierReturn", "Status unit sudah berubah.");
      tx.move(u, r.previous, r.id, today(), {}, note);
    } else {
      ensure(
        ["Pending", "Archived"].includes(r.status) &&
          ["Returned", "Archived"].includes(u.status),
        "Unit sudah dikembalikan ke stok.",
      );
      const s = await tx.get("sales", r.sale),
        total = s.total + r.net,
        paid = s.paid + r.refund,
        cost = s.cost + r.cost;
      tx.put(
        "sales",
        s.id,
        paymentState(paid, total),
        {
          ...s,
          total,
          cost,
          profit: total - cost,
          paid,
          balance: total - paid,
          refund: s.refund - r.refund,
          returned: s.returned - 1,
          items: s.items.map((i: Row) =>
            i.line === r.line ? { ...i, returned: false } : i,
          ),
        },
        s,
      );
      for (const k of ["sold", "shipped"]) {
        const line = await tx.get(k, r.line);
        tx.put(k, r.line, "Sold", line, line);
      }
      if (r.end) {
        const w = await tx.get("warranties", r.line);
        if (!w.revoked) tx.put("warranties", w.id, "Active", w, w);
      }
      tx.move(u, "Sold", r.sale, today(), { sale: r.sale }, note);
    }
    if (r.refund) {
      const payment = await tx.get("payments", r.id);
      tx.put("payments", r.id, "Cancelled", payment, payment);
    }
    tx.put("returns", r.id, "Cancelled", { ...r, cancelNote: note }, r);
    return {
      id: r.id,
      amount: r.direction === "Supplier" ? -r.refund : r.refund,
      note,
    };
  }
  if (a === "editSale") {
    const s = await tx.get("sales", p.id, p.version);
    ensure(s.status !== "Cancelled", "Invoice dibatalkan.");
    const day = p.date === undefined ? s.date : date.parse(p.date);
    const due =
      p.due === undefined ? s.due : z.iso.date().nullable().parse(p.due);
    ensure(!due || due >= day, "Jatuh tempo sebelum tanggal penjualan.");
    const customer = buyer.parse(p);
    const note = text.parse(p.note);
    const hasItems = Array.isArray(p.items);
    const nextDiscount =
      p.discount === undefined ? (s.discount ?? 0) : money.parse(p.discount);
    const nextFees =
      p.fees === undefined ? (s.fees ?? 0) : money.parse(p.fees);
    const financialChanged =
      hasItems ||
      nextDiscount !== (s.discount ?? 0) ||
      nextFees !== (s.fees ?? 0);
    let nextData: Row = {
      ...s,
      ...customer,
      date: day,
      note,
      due,
    };
    let nextStatus = s.status;
    if (financialChanged) {
      ensure(
        !s.returned && s.status !== "Refunded",
        "Invoice dengan retur tidak bisa diubah nominalnya.",
      );
      const editedMap = new Map<string, Row>(
        (hasItems ? p.items : []).map((it: Row) => [it.line || it.unit, it]),
      );
      const nextItems = s.items.map((item: Row) => {
        const patchItem = editedMap.get(item.line) || editedMap.get(item.unit);
        if (!patchItem) return item;
        const price =
          patchItem.price === undefined
            ? item.price
            : money.positive().parse(patchItem.price);
        const end =
          patchItem.end === undefined
            ? item.end
            : z.iso.date().or(z.literal("")).nullish().parse(patchItem.end) ||
              undefined;
        ensure(!end || end >= day, "Garansi berakhir sebelum tanggal jual.");
        return { ...item, price, end };
      });
      const { portions, ...summary } = totals(
        nextItems,
        nextDiscount,
        nextFees,
      );
      ensure(
        s.paid <= summary.total,
        "Total baru lebih kecil dari nominal yang sudah dibayar.",
      );
      const lines = nextItems.map((x: Row, i: number) => ({
        ...x,
        net: portions[i],
      }));
      nextStatus = paymentState(s.paid, summary.total);
      nextData = {
        ...nextData,
        ...summary,
        discount: nextDiscount,
        fees: nextFees,
        items: lines,
        balance: summary.total - s.paid,
        due: summary.total > s.paid ? due : undefined,
      };
    }
    tx.put("sales", s.id, nextStatus, nextData, s);
    const out = await tx.get("outgoing", s.id);
    tx.put(
      "outgoing",
      s.id,
      out.status,
      { ...out, ...nextData, sale: s.id },
      out,
    );
    for (const item of nextData.items) {
      const linePatch = {
        price: item.price,
        net: item.net,
        end: item.end,
        date: day,
        customerName: customer.customerName,
        phone: customer.phone,
      };
      for (const k of ["sold", "shipped"]) {
        const row = await tx.get(k, item.line);
        tx.put(k, item.line, row.status, { ...row, ...linePatch }, row);
      }
      if (financialChanged) {
        const hasWarranty = await tx
          .q("SELECT id FROM warranty_records WHERE id=?", item.line)
          .first();
        if (hasWarranty) {
          const w = await tx.get("warranties", item.line);
          if (item.end)
            tx.put(
              "warranties",
              w.id,
              w.revoked ? "Cancelled" : "Active",
              {
                ...w,
                end: item.end,
                date: day,
                customerName: customer.customerName,
                phone: customer.phone,
              },
              w,
            );
          else
            tx.put(
              "warranties",
              w.id,
              "Cancelled",
              { ...w, end: undefined, revoked: true },
              w,
            );
        } else if (item.end) {
          tx.put("warranties", item.line, "Active", {
            ...item,
            date: day,
            sale: s.id,
            customerName: customer.customerName,
            phone: customer.phone,
          });
        }
      }
    }
    for (const k of ["warranties", "trades", "payments", "returns"]) {
      if (k === "warranties" && financialChanged) continue;
      const links = await tx
        .q("SELECT id FROM " + table[k] + " WHERE sale_id=?", s.id)
        .all<Row>();
      for (const link of links.results) {
        const r = await tx.get(k, link.id);
        tx.put(
          k,
          r.id,
          r.status,
          {
            ...r,
            customerName: customer.customerName,
            ...(k === "warranties" ? { phone: customer.phone, date: day } : {}),
          },
          r,
        );
      }
    }
    return { id: s.id, amount: nextData.total - s.total };
  }
  if (a === "editWarranty") {
    const w = await tx.get("warranties", p.id, p.version),
      s = await tx.get("sales", w.sale);
    const end = z.iso.date().parse(p.end);
    ensure(w.status === "Active" && end >= w.date, "Periksa tanggal garansi.");
    tx.put(
      "warranties",
      w.id,
      p.active ? "Active" : "Cancelled",
      { ...w, end, revoked: !p.active },
      w,
    );
    tx.put(
      "sales",
      s.id,
      s.status,
      {
        ...s,
        items: s.items.map((i: Row) =>
          i.line === w.id ? { ...i, end: p.active ? end : undefined } : i,
        ),
      },
      s,
    );
    return { id: w.id };
  }
  if (a === "cancelClaim" || a === "editClaim") {
    const r = await tx.get("claims", p.id, p.version);
    ensure(r.status !== "Cancelled", "Klaim dibatalkan.");
    tx.put(
      "claims",
      r.id,
      a === "cancelClaim" ? "Cancelled" : "Final",
      { ...r, note: name.parse(p.note) },
      r,
    );
    return { id: r.id };
  }
  if (a === "editTrade") {
    const r = await tx.get("trades", p.id, p.version);
    ensure(r.status === "Under Inspection", "Tukar tambah sudah diproses.");
    const model = id.parse(p.model);
    await tx.active("model", model);
    const s = await tx.get("sales", r.sale);
    tx.put("sales", s.id, s.status, { ...s, tradeModel: model }, s);
    tx.put(
      "trades",
      r.id,
      r.status,
      {
        ...r,
        model,
        imei: imei.nullish().parse(p.imei),
        note: text.parse(p.note),
      },
      r,
    );
    return { id: r.id };
  }
  if (a === "cancelPayment" || a === "editPayment") {
    const row = await tx.get("payments", p.id, p.version);
    ensure(
      row.status === "Paid" &&
        row.sale &&
        row.amount > 0 &&
        row.method &&
        row.method !== "payment_methods-7",
      "Gunakan transaksi asal untuk mengubah pembayaran ini.",
    );
    const s = await tx.get("sales", row.sale);
    ensure(
      !s.returned && !["Cancelled", "Refunded"].includes(s.status),
      "Invoice ditutup atau memiliki retur.",
    );
    const next = a === "editPayment" ? payment.parse(p) : null;
    const paid = s.paid - row.amount + (next?.amount || 0);
    ensure(paid >= 0 && paid <= s.total, "Periksa nominal pembayaran.");
    if (next) {
      const day = date.parse(p.date);
      ensure(day >= s.date, "Pembayaran mendahului penjualan.");
      const method = await tx.active("method", next.method);
      ensure(method.id !== "payment_methods-7", "Pilih metode lain.");
      const account = accountId.parse(next.account || method.account),
        delay = next.delay ?? method.delay ?? 0;
      await tx.active("account", account);
      tx.put(
        "payments",
        row.id,
        "Paid",
        {
          ...row,
          ...next,
          date: day,
          delay,
          account,
          settles: days(day, delay),
        },
        row,
      );
    } else
      tx.put(
        "payments",
        row.id,
        "Cancelled",
        { ...row, cancelNote: name.parse(p.note) },
        row,
      );
    tx.put(
      "sales",
      s.id,
      paymentState(paid, s.total),
      { ...s, paid, balance: s.total - paid },
      s,
    );
    return { id: s.id, amount: paid - s.paid };
  }
  if (a === "claim") {
    const w = await tx.get("warranties", p.id, p.version),
      key = uid("cl");
    ensure(w.status === "Active" && w.end >= today(), "Garansi tidak aktif.");
    tx.put("claims", key, "Final", {
      record: w.id,
      sale: w.sale,
      customerName: w.customerName,
      imei: w.imei,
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
      imei: t.imei || p.imei,
      cost: t.value,
    });
    await tx.validateUnit(d);
    if (p.supplier) await tx.active("supplier", id.parse(p.supplier));
    const unit = uid("ip");
    tx.move(
      { ...d, id: unit, supplier: p.supplier, date: today(), trade: t.id },
      d.stage || "Available",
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
      (r.status === "Pending" && u.status === "Returned") ||
        (r.status === "Archived" &&
          u.status === "Archived" &&
          r.direction !== "Supplier"),
      "Retur sudah diproses.",
    );
    const status = z
      .enum(["Available", "Maintenance", "Archived"])
      .parse(p.target);
    const nextCost =
      status !== "Archived" && p.cost !== undefined && p.cost !== ""
        ? money.parse(p.cost)
        : undefined;
    tx.move(
      u,
      status,
      r.id,
      today(),
      {
        sale: null,
        condition: r.condition,
        ...(nextCost !== undefined
          ? {
              cost: nextCost,
              baseCost: nextCost,
              extraCost: 0,
              recommended: nextCost,
            }
          : {}),
      },
      name.parse(p.note),
    );
    tx.put(
      "returns",
      r.id,
      status === "Archived" ? "Archived" : "Approved",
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
    await pay(tx, [d], s.id, day, s.customerName, key);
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
    day = a === "return" ? date.parse(p.date || today()) : today();
  ensure(day >= s.date, "Tanggal retur sebelum penjualan.");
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
  if (p.returnReason) await tx.active("returnReason", id.parse(p.returnReason));
  if (p.condition) await tx.active("condition", id.parse(p.condition));
  const account = accountId.parse(p.account);
  if (p.refund) await tx.active("account", account);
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
    customerName: s.customerName,
    account,
    sale: s.id,
    direction: "Customer",
    date: day,
    note,
    condition: p.condition || item.condition,
    returnReason: p.returnReason,
    refund,
  });
  if (refund)
    tx.put("payments", key, "Refunded", {
      customerName: s.customerName,
      account,
      sale: s.id,
      date: day,
      amount: -refund,
      settles: day,
      note: "Retur pelanggan",
      ref: key,
    });
  return { id: key, amount: -refund };
}
