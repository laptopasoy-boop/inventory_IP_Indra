import { photos } from "./photos";
import { z } from "zod";
import { today, masters, type Row } from "../shared/meta";
import {
  Tx,
  can,
  ensure,
  date,
  id,
  imei,
  metaSchema,
  text,
  name,
  photo,
  uid,
  unitSchema,
} from "./store";
import { saveUser } from "./auth";
import { sales } from "./sales";
const distinct = (a: string[]) =>
  ensure(new Set(a).size === a.length, "Unit yang sama dipilih dua kali.");
async function receive(tx: Tx, p: Row) {
  const d = z
    .object({
      date: date.or(z.literal("")).default(""),
      supplier: id.nullish(),
      note: text,
      items: z.array(unitSchema).min(1).max(50),
    })
    .parse(p);
  const key = uid("in");
  distinct(
    d.items.flatMap((x) =>
      [x.imei, x.imei2].filter((v): v is string => !!v && v.length === 15),
    ),
  );
  if (d.supplier) await tx.active("supplier", d.supplier);
  const items = d.items.map(({ stage, ...item }) => {
    const status = stage || (d.date ? "Available" : "Transit");
    return {
      ...item,
      id: uid("ip"),
      supplier: d.supplier,
      date: status === "Transit" ? "" : d.date || today(),
      receipt: key,
      status,
    };
  });
  const amount = items.reduce((a, i) => a + i.cost, 0);
  tx.put("incoming", key, "Final", {
    ...d,
    date: items
      .map((i) => i.date)
      .sort()
      .at(-1),
    items,
    amount,
    quantity: items.length,
  });
  for (const item of items) {
    await tx.validateUnit(item);
    tx.move(item, item.status, key, item.date, {}, d.note, true);
    tx.put("received", item.id, "Final", { ...item, unit: item.id });
  }
  return { id: key, amount };
}
async function count(tx: Tx, p: Row) {
  const data = z
    .object({
      location: id,
      date,
      note: text,
      final: z.boolean(),
      scans: z.array(z.union([id, imei])).max(5000),
      checked: z
        .array(z.union([id, imei]))
        .max(5000)
        .default([]),
    })
    .parse(p);
  const old = p.id ? await tx.get("counts", p.id, p.version) : undefined;
  ensure(
    !old || (old.status === "Draft" && old.location === data.location),
    "Sesi sudah final atau lokasinya berubah.",
  );
  const key = old?.id || uid("op");
  await tx.active("location", data.location);
  const lookup = async () =>
    (
      await tx
        .q(
          "SELECT id,imei,imei2,model_id AS model FROM inventory_units WHERE location_id=? AND status IN ('Available','Maintenance','Damaged','Under Inspection')",
          data.location,
        )
        .all<Row>()
    ).results;
  const snapshot: Row[] = old?.snapshot || (await lookup());
  const scans = new Set(data.scans),
    checked = new Set(data.checked),
    lines: Row[] = [];
  for (const u of snapshot) {
    for (const code of [u.imei, u.imei2])
      if (code && scans.has(code))
        ensure(
          snapshot.filter((x) => [x.imei, x.imei2].includes(code)).length === 1,
          "IMEI sama. Pilih unit berdasarkan ID.",
        );
    const found = scans.has(u.id) || scans.has(u.imei) || scans.has(u.imei2);
    scans.delete(u.id);
    ensure(
      !scans.has(u.imei) || !scans.has(u.imei2),
      "Dua IMEI mengacu ke unit yang sama.",
    );
    scans.delete(u.imei);
    scans.delete(u.imei2);
    lines.push({
      unit: u.id,
      model: u.model,
      imei: u.imei,
      expected: 1,
      actual: found ? 1 : 0,
      status: found
        ? "Sesuai"
        : data.final || checked.has(u.id) || checked.has(u.imei)
          ? "Kurang"
          : "Belum diperiksa",
    });
  }
  for (const code of scans)
    lines.push({ imei: code, expected: 0, actual: 1, status: "Lebih" });
  const status = data.final ? "Final" : "Draft";
  tx.put(
    "counts",
    key,
    status,
    {
      ...data,
      snapshot,
      quantity: snapshot.length,
      actual: lines.reduce((n, l) => n + l.actual, 0),
      missing: lines.filter((x) => x.status === "Kurang").length,
      extra: scans.size,
    },
    old,
  );
  if (old) tx.add("DELETE FROM stock_opname_details WHERE session_id=?", key);
  for (const l of lines)
    tx.put("lines", uid("ln"), l.status, {
      ...l,
      location: data.location,
      session: key,
      date: data.date,
      note: data.note,
      difference: l.status === "Belum diperiksa" ? null : l.actual - l.expected,
      sessionStatus: status,
    });
  return { id: key };
}
export async function command(tx: Tx, p: Row): Promise<Row> {
  const admin = tx.actor.role === "admin",
    a = tx.action;
  ensure(
    admin ||
      (can(tx.actor, "operations") &&
        !["master", "user", "settings", "approve"].includes(a)),
    "Akses ditolak.",
    403,
  );
  if (p.id) z.number().int().positive().parse(p.version);
  if (a === "user") return saveUser(tx, p);
  if (a === "master" || a === "settings") {
    const k = a === "settings" ? "settings" : id.parse(p.kind);
    ensure(
      a === "settings" || Object.hasOwn(masters, k),
      "Master tidak valid.",
    );
    const d = metaSchema.parse(p),
      key = p.id || uid("md"),
      old = p.id ? await tx.get(k, key, p.version) : undefined;
    if (a === "settings")
      ensure(key === "shop" && d.active, "Data toko tidak valid.");
    if (k === "method" && d.account) await tx.active("account", d.account);
    if (k === "method" && key === "payment_methods-7")
      ensure(d.active, "Tukar tambah harus tetap aktif.");
    tx.put(
      k,
      key,
      d.active ? "Active" : "Inactive",
      { ...d, date: old?.date || today() },
      old,
    );
    return { id: key };
  }
  if (a === "receive") return receive(tx, p);
  if (a === "count") return count(tx, p);
  if (a === "deleteCount") {
    const c = await tx.get("counts", p.id, p.version);
    const note = text.parse(p.note);
    tx.add("DELETE FROM stock_opname_details WHERE session_id=?", c.id);
    tx.add("DELETE FROM stock_opname_sessions WHERE id=?", c.id);
    return { id: c.id, note };
  }
  if (a === "purgeRecord") {
    const kind = z
      .enum([
        "incoming",
        "sales",
        "outgoing",
        "profit",
        "payments",
        "returns",
        "claims",
        "trades",
      ])
      .parse(p.kind);
    const k = ["outgoing", "profit"].includes(kind) ? "sales" : kind;
    const row = await tx.get(k, p.id, p.version);
    ensure(
      row.status === "Cancelled",
      "Hanya data berstatus Dibatalkan yang bisa dihapus permanen.",
    );
    const note = text.parse(p.note);
    if (k === "incoming") {
      tx.add("DELETE FROM stock_in_details WHERE receipt_id=?", row.id);
      tx.add("DELETE FROM stock_in_transactions WHERE id=?", row.id);
    } else if (k === "sales") {
      tx.add("DELETE FROM sale_details WHERE sale_id=?", row.id);
      tx.add("DELETE FROM stock_out_details WHERE sale_id=?", row.id);
      tx.add("DELETE FROM stock_out_transactions WHERE id=?", row.id);
      tx.add("DELETE FROM warranty_records WHERE sale_id=? AND status='Cancelled'", row.id);
      tx.add("DELETE FROM payments WHERE sale_id=? AND status='Cancelled'", row.id);
      tx.add("DELETE FROM trade_in_transactions WHERE sale_id=? AND status='Cancelled'", row.id);
      tx.add("DELETE FROM sales WHERE id=?", row.id);
    } else if (k === "payments") {
      tx.add("DELETE FROM payments WHERE id=?", row.id);
    } else if (k === "returns") {
      tx.add("DELETE FROM returns WHERE id=?", row.id);
    } else if (k === "claims") {
      tx.add("DELETE FROM warranty_claims WHERE id=?", row.id);
    } else if (k === "trades") {
      tx.add("DELETE FROM trade_in_transactions WHERE id=?", row.id);
    }
    return { id: row.id, note };
  }
  if (a === "editReceipt" || a === "cancelIn") {
    const receipt = await tx.get("incoming", p.id, p.version);
    ensure(receipt.status === "Final", "Penerimaan sudah dibatalkan.");
    if (a === "cancelIn") {
      const note = name.parse(p.note);
      for (const item of receipt.items) {
        const u = await tx.get("units", item.id);
        if (u.status === "Deleted") continue;
        ensure(
          ["Available", "Transit", "Maintenance"].includes(u.status) && !u.sale,
          "Sudah ada perubahan pada unit. Batalkan operasi terkait terlebih dahulu.",
        );
        tx.move(u, "Deleted", p.id, today(), {}, note);
        const d = await tx.get("received", item.id);
        tx.put("received", item.id, "Cancelled", d, d);
      }
      tx.put(
        "incoming",
        p.id,
        "Cancelled",
        {
          ...receipt,
          note,
          cancelDate: today(),
        },
        receipt,
      );
      return { id: p.id, note, amount: -receipt.amount };
    }
    const note = text.parse(p.note);
    const nextSupplier =
      p.supplier === undefined
        ? receipt.supplier
        : id.nullish().parse(p.supplier);
    if (nextSupplier) await tx.active("supplier", nextSupplier);
    const nextDate =
      p.date === undefined
        ? receipt.date
        : date.or(z.literal("")).parse(p.date) || undefined;
    const nextItems = receipt.items.map((item: Row) => ({
      ...item,
      supplier: nextSupplier,
      ...(nextDate && item.date ? { date: nextDate } : {}),
    }));
    for (const item of receipt.items) {
      const u = await tx.get("units", item.id);
      if (u.status === "Deleted") continue;
      const d = await tx.get("received", item.id);
      tx.put(
        "received",
        item.id,
        d.status,
        {
          ...d,
          supplier: nextSupplier,
          ...(nextDate && d.date ? { date: nextDate } : {}),
        },
        d,
      );
      if (!u.sale) {
        tx.put(
          "units",
          u.id,
          u.status,
          {
            ...u,
            supplier: nextSupplier,
            ...(nextDate && u.status !== "Transit" ? { date: nextDate } : {}),
          },
          u,
        );
      }
    }
    tx.put(
      "incoming",
      p.id,
      "Final",
      {
        ...receipt,
        supplier: nextSupplier,
        ...(nextDate !== undefined ? { date: nextDate } : {}),
        items: nextItems,
        note,
      },
      receipt,
    );
    return { id: p.id, note, amount: 0 };
  }
  if (a === "editUnit" || a === "deleteUnit") {
    const u = await tx.get("units", p.id, p.version);
    ensure(
      [
        "Available",
        "Transit",
        "Maintenance",
        "Damaged",
        "Under Inspection",
      ].includes(u.status),
      "Unit tidak tersedia.",
    );
    if (a === "deleteUnit") {
      ensure(
        u.receipt && !u.sale,
        "Hanya unit penerimaan yang bisa dibatalkan.",
      );
      tx.move(u, "Deleted", p.id, today(), {}, name.parse(p.note));
      const detail = await tx.get("received", u.id);
      tx.put("received", u.id, "Cancelled", detail, detail);
      const r = await tx.get("incoming", u.receipt);
      const items = r.items.filter((i: Row) => i.id !== u.id);
      tx.put(
        "incoming",
        r.id,
        items.length ? "Final" : "Cancelled",
        {
          ...r,
          items,
          quantity: items.length,
          amount: r.amount - u.cost,
          ...(items.length ? {} : { cancelDate: today() }),
        },
        r,
      );
    } else {
      const { stage, ...fields } = unitSchema.parse(p);
      const status = stage || u.status;
      ensure(
        !u.trade || fields.cost === u.cost,
        "Nilai tukar tambah tidak dapat diubah di sini.",
      );
      const day =
        status === "Transit" ? "" : date.parse(p.date || u.date || today());
      const d = {
        ...fields,
        date: day,
        supplier:
          p.supplier === undefined
            ? u.supplier
            : id.nullish().parse(p.supplier),
      };
      if (d.supplier) await tx.active("supplier", d.supplier);
      await tx.validateUnit(d);
      if (u.receipt) {
        const r = await tx.get("incoming", u.receipt),
          detail = await tx.get("received", u.id);
        tx.put("received", u.id, "Final", { ...detail, ...d }, detail);
        tx.put(
          "incoming",
          r.id,
          r.status,
          {
            ...r,
            date: r.items
              .map((i: Row) => (i.id === u.id ? d.date : i.date))
              .sort()
              .at(-1),
            supplier: r.items.length === 1 ? d.supplier : r.supplier,
            items: r.items.map((i: Row) =>
              i.id === u.id ? { ...i, ...d, status } : i,
            ),
            amount: r.amount + d.cost - u.cost,
          },
          r,
        );
      }
      tx.move(
        { ...u, date: day },
        status,
        u.id,
        day >= (u.lastDate || "") ? day : u.lastDate || "",
        d,
        d.note,
      );
    }
    return { id: p.id, amount: a === "deleteUnit" ? -u.cost : 0, note: p.note };
  }
  if (a === "transfer") {
    const d = z
      .object({
        units: z.array(id).min(1).max(50),
        destination: id,
        date,
        note: text,
      })
      .parse(p);
    distinct(d.units);
    await tx.active("location", d.destination);
    const group = uid("tr");
    for (const key of d.units) {
      const u = await tx.get("units", key);
      ensure(
        u.location !== d.destination &&
          ["Available", "Maintenance", "Damaged", "Under Inspection"].includes(
            u.status,
          ),
        "Tujuan sama atau unit sedang terkunci.",
      );
      const ref = uid("tf");
      tx.put("transfers", ref, "Final", {
        ...u,
        unit: key,
        group,
        date: d.date,
        destination: d.destination,
        note: d.note,
      });
      tx.move(u, u.status, ref, d.date, { location: d.destination }, d.note);
    }
    return { id: group };
  }
  if (a === "adjust") {
    const d = z
      .object({
        unit: id,
        reason: id,
        note: name,
        photo,
        target: z.enum([
          "Available",
          "Maintenance",
          "Damaged",
          "Under Inspection",
        ]),
      })
      .parse(p);
    const u = await tx.get("units", d.unit);
    await tx.active("reason", d.reason);
    if (d.photo)
      ensure(await photos(tx.env).head(d.photo), "Foto tidak ditemukan");
    ensure(
      ["Available", "Maintenance", "Damaged", "Under Inspection"].includes(
        u.status,
      ) && d.target !== u.status,
      "Koreksi status tidak diizinkan.",
    );
    const key = uid("adj");
    tx.put("adjustments", key, "Pending", {
      ...d,
      previous: u.status,
      imei: u.imei,
      unitVersion: u.version,
      location: u.location,
      model: u.model,
      date: today(),
    });
    return { id: key };
  }
  if (a === "approve") {
    const d = await tx.get("adjustments", p.id, p.version),
      yes = z.boolean().parse(p.accept);
    ensure(d.status === "Pending", "Sudah ditinjau.");
    if (yes) {
      const u = await tx.get("units", d.unit, d.unitVersion);
      tx.move(u, d.target, d.id, today(), {}, d.note);
    }
    tx.put(
      "adjustments",
      d.id,
      yes ? "Approved" : "Rejected",
      { ...d, reviewer: tx.actor.id },
      d,
    );
    return { id: d.id };
  }
  return sales(tx, p);
}
