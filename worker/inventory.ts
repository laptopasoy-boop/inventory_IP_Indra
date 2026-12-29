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
      date,
      supplier: id,
      note: text,
      items: z.array(unitSchema).min(1).max(50),
    })
    .parse(p);
  const key = uid("in");
  distinct(d.items.flatMap((x) => (x.imei2 ? [x.imei, x.imei2] : [x.imei])));
  await tx.active("supplier", d.supplier);
  const items = d.items.map((item) => ({
    ...item,
    id: uid("ip"),
    supplier: d.supplier,
    date: d.date,
    receipt: key,
  }));
  const amount = items.reduce((a, i) => a + i.cost, 0);
  tx.put("incoming", key, "Final", {
    ...d,
    items,
    amount,
    quantity: items.length,
  });
  for (const item of items) {
    await tx.validateUnit(item);
    tx.move(item, "Available", key, d.date, {}, d.note, true);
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
      scans: z.array(imei).max(5000),
      checked: z.array(imei).max(5000).default([]),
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
          "SELECT id,imei,imei2,model_id AS model FROM inventory_units WHERE location_id=? AND status NOT IN ('Sold','Deleted')",
          data.location,
        )
        .all<Row>()
    ).results;
  const snapshot: Row[] = old?.snapshot || (await lookup());
  const scans = new Set(data.scans),
    checked = new Set(data.checked),
    lines: Row[] = [];
  for (const u of snapshot) {
    const found = scans.has(u.imei) || scans.has(u.imei2);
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
        : data.final || checked.has(u.imei)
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
        ![
          "master",
          "user",
          "settings",
          "approve",
          "editUnit",
          "cancelIn",
          "void",
          "deleteUnit",
          "editReceipt",
          "acceptReturn",
          "acceptTrade",
        ].includes(a)),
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
    if (["supplier", "customer"].includes(k))
      ensure(d.phone.trim(), "Nomor telepon wajib diisi.");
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
  if (a === "editReceipt" || a === "cancelIn") {
    const receipt = await tx.get("incoming", p.id, p.version),
      note = name.parse(p.note);
    ensure(receipt.status === "Final", "Penerimaan sudah dibatalkan.");
    if (a === "cancelIn")
      for (const item of receipt.items) {
        const u = await tx.get("units", item.id);
        if (u.status === "Deleted") continue;
        ensure(
          u.status === "Available" && u.version === 1,
          "Sudah ada perubahan pada unit. Batalkan operasi terkait terlebih dahulu.",
        );
        tx.move(u, "Deleted", p.id, today(), {}, note);
        const d = await tx.get("received", item.id);
        tx.put("received", item.id, "Cancelled", d, d);
      }
    tx.put(
      "incoming",
      p.id,
      a === "cancelIn" ? "Cancelled" : "Final",
      {
        ...receipt,
        note,
        ...(a === "cancelIn" ? { cancelDate: today() } : {}),
      },
      receipt,
    );
    return { id: p.id, note, amount: a === "cancelIn" ? -receipt.amount : 0 };
  }
  if (a === "editUnit" || a === "deleteUnit") {
    const u = await tx.get("units", p.id, p.version);
    ensure(u.status === "Available", "Unit tidak tersedia.");
    if (a === "deleteUnit") {
      ensure(
        u.version === 1 && u.receipt,
        "Hanya unit baru tanpa pergerakan lanjutan yang bisa dibatalkan.",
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
      const d = unitSchema.parse(p);
      await tx.validateUnit(d);
      ensure(
        d.location === u.location,
        "Gunakan transfer untuk mengganti lokasi.",
      );
      ensure(
        (u.version === 1 && u.receipt) ||
          (d.cost === u.cost &&
            u.imei === d.imei &&
            (u.imei2 ?? null) === (d.imei2 ?? null)),
        "Modal dan IMEI setelah pergerakan tidak dapat diubah.",
      );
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
            items: r.items.map((i: Row) =>
              i.id === u.id ? { ...i, ...d } : i,
            ),
            amount: r.amount + d.cost - u.cost,
          },
          r,
        );
      }
      tx.move(u, u.status, u.id, u.lastDate, d, d.note);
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
          ["Available", "Damaged", "Under Inspection"].includes(u.status),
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
        target: z.enum(["Available", "Damaged", "Under Inspection"]),
      })
      .parse(p);
    const u = await tx.get("units", d.unit);
    await tx.active("reason", d.reason);
    if (d.photo)
      ensure(await photos(tx.env).head(d.photo), "Foto tidak ditemukan");
    ensure(
      ["Available", "Damaged", "Under Inspection"].includes(u.status) &&
        d.target !== u.status,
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
  if (a === "reserve") {
    const d = z
      .object({ unit: id, customer: id, until: z.iso.date(), note: text })
      .parse(p);
    const u = await tx.get("units", d.unit);
    await tx.active("customer", d.customer);
    ensure(
      u.status === "Available" && d.until >= today(),
      "Unit tidak tersedia atau masa berlaku sudah lewat.",
    );
    const key = uid("rs");
    tx.put("reservations", key, "Reserved", {
      ...d,
      date: today(),
      imei: u.imei,
      model: u.model,
      location: u.location,
    });
    tx.move(u, "Reserved", key, today(), { reservation: key });
    return { id: key };
  }
  if (a === "release") {
    const r = await tx.get("reservations", p.id, p.version),
      u = await tx.get("units", r.unit);
    ensure(
      r.status === "Reserved" && u.reservation === r.id,
      "Reservasi sudah selesai.",
    );
    tx.put(
      "reservations",
      r.id,
      r.until < today() ? "Expired" : "Cancelled",
      { ...r, cancelDate: today() },
      r,
    );
    tx.move(u, "Available", r.id, today(), { reservation: null });
    return { id: r.id };
  }
  return sales(tx, p);
}
