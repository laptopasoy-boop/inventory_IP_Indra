import { photos, type PhotoEnv } from "./photos";
import { table, masters, today, type Row } from "../shared/meta";
import { z } from "zod";
export type Env = PhotoEnv & { DB: D1Database; ISTORE_PEPPER?: string };
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function ensure(v: unknown, message: string, status = 400): asserts v {
  if (!v) throw new Problem(message, status);
}
export const uid = (prefix: string) =>
  prefix.toUpperCase() +
  "-" +
  crypto.randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase();
export const sql = (db: D1Database, q: string, ...args: unknown[]) =>
  db.prepare(q).bind(...args);
export const json = (v: unknown) => JSON.stringify(v ?? null);
export const can = (u: Row, p: string) =>
  u.role === "admin" || u.permissions.includes(p);
export const safe = (s: Row) => {
  const { password_hash, token_hash, data, ...publicData } = s;
  return publicData;
};
export function decode(r: Row): Row {
  const {
    id,
    status,
    version,
    created_at,
    updated_at,
    created_by,
    username,
    role,
  } = r;
  return {
    ...JSON.parse(r.data),
    id,
    status,
    version,
    createdAt: created_at,
    updatedAt: updated_at,
    createdBy: created_by,
    ...(username ? { username, role } : {}),
  };
}
export function audit(
  db: D1Database,
  who: string | null,
  module: string,
  action: string,
  ref: string,
  before?: Row,
  after?: Row,
) {
  return sql(
    db,
    "INSERT INTO audit_logs(created_by,module,action,ref,before_data,after_data) VALUES (?,?,?,?,?,?)",
    who,
    module,
    action,
    ref,
    json(before),
    json(after),
  );
}
export const name = z.string().trim().min(1).max(120),
  text = z.string().trim().max(1000).default(""),
  money = z.number().int().min(0).max(100_000_000_000),
  date = z.iso.date().refine((v) => v <= today(), "Tanggal belum terjadi"),
  photo = z
    .string()
    .regex(/^photo-[a-f0-9-]{36}$/)
    .optional();
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const imei = z
  .string()
  .regex(/^(?:\d{4}|\d{15})$/, "Gunakan 4 digit terakhir IMEI");
export const unitSchema = z
  .object({
    model: id,
    color: id,
    capacity: id.nullish(),
    type: id.nullish(),
    condition: id.nullish(),
    imei: imei.nullish(),
    imei2: imei.nullish(),
    serial: z.string().trim().min(1).max(80).nullish(),
    battery: z.number().int().min(0).max(100).nullish(),
    baseCost: money.optional(),
    extraCost: money.default(0),
    extraCostNote: text,
    cost: money.default(0),
    recommended: money.default(0),
    location: id.nullish(),
    stage: z.enum(["Transit", "Maintenance", "Available"]).optional(),
    note: text,
    photo,
  })
  .transform((d) => {
    const baseCost = d.baseCost ?? d.cost;
    const extraCost = d.extraCost ?? 0;
    const total = baseCost + extraCost;
    if (!Number.isSafeInteger(total))
      throw new RangeError("Total modal terlalu besar.");
    return {
      ...d,
      baseCost,
      extraCost,
      cost: total,
      recommended: d.recommended || total,
    };
  });
export const metaSchema = z.object({
  name,
  phone: z.string().max(30).default(""),
  address: text,
  note: text,
  logo: z
    .string()
    .max(300000)
    .refine(
      (v) => !v || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
      "Format logo tidak valid.",
    )
    .optional(),
  opening: money.optional(),
  monthlyTarget: money.optional(),
  delay: z.number().int().min(0).max(365).optional(),
  account: id.nullish(),
  active: z.boolean().default(true),
});
export class Tx {
  writes: D1PreparedStatement[] = [];
  private cache = new Map<string, Row>();
  constructor(
    public env: Env,
    public actor: Row,
    public action: string,
  ) {}
  get db() {
    return this.env.DB;
  }
  q(q: string, ...args: unknown[]) {
    return sql(this.db, q, ...args);
  }
  add(q: string, ...args: unknown[]) {
    this.writes.push(this.q(q, ...args));
  }
  guard(q: string, ...args: unknown[]) {
    this.add(
      "INSERT INTO assertions SELECT 0 WHERE NOT EXISTS (" + q + ")",
      ...args,
    );
  }
  async get(k: string, key: string, version?: number) {
    id.parse(key);
    const key2 = k + "/" + key;
    let row = this.cache.get(key2);
    if (!row) {
      const raw = await this.q(
        "SELECT * FROM " + table[k] + " WHERE id=?",
        key,
      ).first();
      ensure(raw, "Data tidak ditemukan (" + k + ").", 404);
      row = decode(raw);
      this.cache.set(key2, row);
      this.guard(
        "SELECT 1 FROM " + table[k] + " WHERE id=? AND version=?",
        key,
        row.version,
      );
    }
    ensure(
      version === undefined || version === row.version,
      "Data berubah. Muat ulang untuk melanjutkan.",
      409,
    );
    return row;
  }
  async active(k: string, key: string) {
    const row = await this.get(k, key);
    ensure(row.status === "Active", "Pilihan " + masters[k] + " tidak aktif.");
    return row;
  }
  async validateUnit(d: Row) {
    await Promise.all(
      ["model", "capacity", "color", "type", "condition", "location"]
        .filter((k) => d[k])
        .map((k) => this.active(k, d[k])),
    );
    if (d.photo)
      ensure(await photos(this.env).head(d.photo), "Foto tidak ditemukan");
  }
  put(k: string, key: string, status: string, data: Row, old?: Row) {
    const {
      id,
      status: _,
      createdAt,
      updatedAt,
      createdBy,
      version,
      ...payload
    } = data;
    const who = this.actor.id;
    if (old)
      this.add(
        "UPDATE " +
          table[k] +
          " SET status=?,data=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?",
        status,
        json(payload),
        key,
      );
    else
      this.add(
        "INSERT INTO " +
          table[k] +
          "(id,status,data,created_by) VALUES(?,?,?,?)",
        key,
        status,
        json(payload),
        who,
      );
    const next = {
      ...payload,
      id: key,
      status,
      version: (old?.version || 0) + 1,
    };
    this.writes.push(audit(this.db, who, k, this.action, key, old, next));
    this.cache.set(k + "/" + key, next);
    return next as Row;
  }
  move(
    unit: Row,
    status: string,
    ref: string,
    day: string,
    patch: Row = {},
    note = "",
    initial = false,
  ) {
    ensure(
      (!unit.date || day >= unit.date) &&
        (!unit.lastDate || day >= unit.lastDate),
      "Tanggal lebih awal dari pergerakan unit terakhir.",
    );
    const next = this.put(
      "units",
      unit.id,
      status,
      { ...unit, ...patch, lastDate: day },
      initial ? undefined : unit,
    );
    this.put("movements", uid("mv"), status, {
      unit: unit.id,
      imei: next.imei,
      ref,
      model: next.model,
      location: next.location,
      from: initial ? null : unit.location,
      previous: initial ? null : unit.status,
      action: this.action,
      date: day,
      note,
    });
    return next;
  }
  async commit(key: string, digest: string, result: Row) {
    ensure(this.writes.length, "Tidak ada perubahan");
    this.guard(
      "SELECT 1 FROM users WHERE id=? AND version=? AND status='Active'",
      this.actor.id,
      this.actor.version,
    );
    this.add(
      "INSERT INTO requests(id,user_id,digest,result) VALUES (?,?,?,?)",
      key,
      this.actor.id,
      digest,
      json(result),
    );
    this.put("history", uid("tx"), "Final", {
      action: this.action,
      ref: result.id,
      date: today(),
      amount: result.amount ?? 0,
      note: result.note ?? "",
    });
    await this.db.batch(this.writes);
  }
}
