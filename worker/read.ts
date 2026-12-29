import { z } from "zod";
import { table, masters, type Row, today, age } from "../shared/meta";
import { adminReports, monetary, fields } from "../shared/reports";
import { ensure, sql, can, decode, audit } from "./store";
export async function catalog(db: D1Database, u: Row) {
  const keys = Object.keys(masters);
  const all = await db.batch<Row>([
    ...keys.map((k) =>
      sql(db, "SELECT id,name,status FROM " + table[k] + " ORDER BY name"),
    ),
    sql(db, "SELECT id,json_extract(data,'$.name') AS name FROM users"),
    sql(db, "SELECT * FROM app_settings WHERE id='shop'"),
  ]);
  return {
    user: u,
    shop: decode(all.at(-1)!.results[0]),
    options: Object.fromEntries(
      [...keys, "users"].map((k, i) => [k, all[i].results]),
    ),
  };
}
const param = z.string().max(120);
const paths: Record<string, string> = {
  overview: "units",
  aging: "units",
  profit: "sales",
  cancelled: "history",
};
const keyField = (k: string) => "json_extract(data,'$." + k + "')";
export async function list(db: D1Database, u: Row, kind: string, f: Row) {
  const k = paths[kind] || kind;
  ensure(
    Object.hasOwn(table, k) && k !== "settings",
    "Modul tidak ditemukan",
    404,
  );
  const exportMode = f.export === "csv" || f.export === "pdf";
  ensure(
    (!adminReports.includes(kind) || u.role === "admin") &&
      (kind !== "profit" || can(u, "finance")) &&
      (!(exportMode || f.report) || can(u, "reports")),
    "Laporan tidak diizinkan.",
    403,
  );
  const size = exportMode
    ? 500
    : Math.min(
        100,
        z.coerce
          .number()
          .int()
          .positive()
          .parse(f.size || 12),
      );
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(1000000)
    .parse(f.page || 1);
  const projection =
    k === "users"
      ? "id,role,status,username,version,created_at,updated_at,created_by,data"
      : "*";
  const clauses: string[] = [],
    args: unknown[] = [];
  function where(q: string, ...a: unknown[]) {
    clauses.push(q);
    args.push(...a);
  }
  let source = table[k],
    dateField =
      Object.hasOwn(masters, k) || ["users", "audit"].includes(k)
        ? "date(created_at,'+7 hours')"
        : "business_date";
  if (kind === "cancelled") {
    source =
      "(SELECT *,date(created_at,'+7 hours') AS cancel_date FROM transaction_logs)";
    where(
      "json_extract(data,'$.action') IN ('cancelIn','void','deleteUnit','release')",
    );
    dateField = "cancel_date";
  }
  if (k === "units") where("status!='Deleted'");
  if (["overview", "aging"].includes(kind)) where("status='Available'");
  if (kind === "profit") where("status!='Cancelled'");
  if (f.from) where(dateField + ">=?", z.iso.date().parse(f.from));
  if (f.to) where(dateField + "<=?", z.iso.date().parse(f.to));
  if (f.from && f.to) ensure(f.to >= f.from, "Rentang tanggal terbalik.");
  if (f.q) {
    const q = param.parse(f.q);
    const search =
      k === "audit"
        ? "module||action||coalesce(ref,'')"
        : k === "users"
          ? "username||data"
          : "data";
    const lookup =
      k === "units"
        ? " OR model_id IN (SELECT id FROM iphone_models WHERE instr(lower(name),lower(?))>0)"
        : "";
    where(
      "(instr(lower(id||" + search + "),lower(?))>0" + lookup + ")",
      q,
      ...(lookup ? [q] : []),
    );
  }
  if (f.status) {
    if (k === "warranties")
      where(
        "(CASE WHEN status='Active' AND json_extract(data,'$.end')<? THEN 'Expired' ELSE status END)=?",
        today(),
        param.parse(f.status),
      );
    else if (k !== "audit") where("status=?", param.parse(f.status));
  }
  if (f.staff) where("created_by=?", param.parse(f.staff));
  if (f.ref && k === "audit") where("ref=?", param.parse(f.ref));
  if (k !== "audit")
    for (const field of [
      "model",
      "supplier",
      "location",
      "type",
      "customer",
      "sale",
      "session",
      "unit",
      "receipt",
      "record",
      "action",
    ]) {
      if (!f[field]) continue;
      const value = param.parse(f[field]),
        a = keyField(field);
      if (
        ["incoming", "outgoing", "sales"].includes(k) &&
        ["model", "supplier", "location", "type"].includes(field)
      )
        where(
          "(" +
            a +
            "=? OR EXISTS(SELECT 1 FROM json_each(data,'$.items') it WHERE json_extract(it.value,'$." +
            field +
            "')=?))",
          value,
          value,
        );
      else if (
        ["model", "location", "supplier", "type"].includes(field) &&
        k !== "units" &&
        k !== "incoming"
      )
        where(
          "(" +
            a +
            "=? OR " +
            keyField("unit") +
            " IN (SELECT id FROM inventory_units WHERE " +
            field +
            "_id=?))",
          value,
          value,
        );
      else
        where(
          (k === "units" &&
          ["model", "location", "supplier", "type"].includes(field)
            ? field + "_id"
            : a) + "=?",
          value,
        );
    }
  if (f.selectable && k === "units")
    where(
      "(status='Available' OR (status='Reserved' AND id IN (SELECT unit_id FROM reservations WHERE status='Reserved' AND customer_id=? AND json_extract(data,'$.until')>=?)))",
      param.parse(f.selectable),
      today(),
    );
  if (f.stock && k === "units") where("status NOT IN ('Sold','Deleted')");
  const filter =
    " FROM " +
    source +
    (clauses.length ? " WHERE " + clauses.join(" AND ") : "");
  const sortFields: Record<string, string> = {
    date: dateField,
    createdAt: "created_at",
    id: "id",
    status: "status",
    age: dateField,
    createdBy: "created_by",
  };
  if (k !== "audit")
    for (const field of fields(kind))
      if (!Object.hasOwn(sortFields, field))
        sortFields[field] = keyField(field);
  const order = Object.hasOwn(sortFields, f.sort)
    ? sortFields[f.sort]
    : "created_at";
  const asc = (f.dir === "asc") !== (f.sort === "age");
  const sums = fields(kind).filter(
    (v) => monetary.includes(v) && !(v === "profit" && !can(u, "finance")),
  );
  const stats = sums
    .map(
      (v) =>
        ",coalesce(sum(CASE WHEN status IN ('Cancelled','Deleted') THEN 0 ELSE " +
        keyField(v) +
        " END),0) AS " +
        v,
    )
    .join("");
  const [meta, rows] = await db.batch<Row>([
    sql(
      db,
      "SELECT count(*) AS count,(SELECT max(id) FROM audit_logs WHERE action NOT IN ('export','login','logout','login_failed')) AS revision" +
        stats +
        filter,
      ...args,
    ),
    sql(
      db,
      "SELECT " +
        projection +
        filter +
        " ORDER BY " +
        order +
        (asc ? " ASC" : " DESC") +
        ",id DESC LIMIT ? OFFSET ?",
      ...args,
      size,
      (page - 1) * size,
    ),
  ]);
  const result = rows.results.map((r: Row) => {
    if (k === "audit")
      return {
        id: r.id,
        createdAt: r.created_at,
        createdBy: r.created_by,
        module: r.module,
        action: r.action,
        ref: r.ref,
        before: JSON.parse(r.before_data),
        after: JSON.parse(r.after_data),
      };
    const data = decode(r);
    if (k === "units") data.age = age(data.date);
    if (kind === "cancelled")
      Object.assign(data, { cancelDate: r.cancel_date, id: data.ref });
    if (k === "warranties" && data.status === "Active" && data.end < today())
      data.status = "Expired";
    if (!can(u, "finance")) delete data.profit;
    return data;
  });
  if (exportMode && page * size >= Number(meta.results[0].count))
    await audit(db, u.id, kind, "export", f.export, undefined, {
      filters: f,
      count: meta.results[0].count,
    }).run();
  return { rows: result, stats: meta.results[0], page, size };
}
export async function dashboard(db: D1Database, u: Row, f: Row) {
  const a = f.from ? z.iso.date().parse(f.from) : "0001-01-01",
    b = f.to ? z.iso.date().parse(f.to) : today();
  ensure(a <= b, "Tanggal akhir mendahului tanggal awal.");
  const q = (s: string) => sql(db, s, a, b);
  const [units, dayIn, dayOut, returns, sold, activity, txs, dist, flow] =
    await db.batch<Row>([
      sql(
        db,
        "SELECT status, count(*) n,sum(cost) value FROM inventory_units WHERE status!='Deleted' GROUP BY status",
      ),
      q(
        "SELECT business_date date,count(*) n FROM stock_in_details WHERE status='Final' AND business_date BETWEEN ? AND ? GROUP BY business_date",
      ),
      q(
        "SELECT business_date date,sum(json_extract(data,'$.total')) total,sum(json_extract(data,'$.profit')) profit,sum(json_extract(data,'$.quantity')) n FROM sales WHERE status!='Cancelled' AND business_date BETWEEN ? AND ? GROUP BY business_date",
      ),
      q(
        "SELECT business_date date,count(*) n FROM returns WHERE business_date BETWEEN ? AND ? GROUP BY business_date",
      ),
      q(
        "SELECT json_extract(data,'$.model') model,count(*) n FROM sale_details WHERE status='Sold' AND business_date BETWEEN ? AND ? GROUP BY model ORDER BY n DESC",
      ),
      q(
        "SELECT * FROM transaction_logs WHERE business_date BETWEEN ? AND ? ORDER BY created_at DESC,rowid DESC LIMIT 7",
      ),
      q(
        "SELECT count(*) n FROM transaction_logs WHERE business_date BETWEEN ? AND ?",
      ),
      sql(
        db,
        "SELECT model_id model,type_id type,location_id location,supplier_id supplier,capacity_id capacity,color_id color,business_date date,count(*) n,sum(cost) value FROM inventory_units WHERE status='Available' GROUP BY model_id,type_id,location_id,supplier_id,capacity_id,color_id,business_date",
      ),
      q(
        "SELECT business_date date,sum((status='Available')-coalesce(json_extract(data,'$.previous')='Available',0)) n FROM inventory_movements WHERE business_date BETWEEN ? AND ? GROUP BY business_date",
      ),
    ]);
  const points = new Map<string, Row>();
  function series(rows: Row[], key: string) {
    for (const row of rows) {
      const d = row.date,
        p = points.get(d) || {
          date: d,
          received: 0,
          out: 0,
          total: 0,
          profit: 0,
          returned: 0,
        };
      p[key] = row.n;
      if (key === "out") {
        p.total = row.total;
        p.profit = can(u, "finance") ? row.profit : 0;
      }
      points.set(d, p);
    }
  }
  series(dayIn.results, "received");
  series(dayOut.results, "out");
  series(returns.results, "returned");
  series(flow.results, "change");
  return {
    stock: units.results,
    series: [...points.values()].sort((x, y) => x.date.localeCompare(y.date)),
    sold: sold.results,
    activity: activity.results.map(decode),
    transactions: txs.results[0].n,
    distribution: dist.results,
  };
}
