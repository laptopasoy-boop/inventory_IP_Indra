import { z } from "zod";
import { table, masters, type Row, today, days } from "../shared/meta";
import { adminReports, monetary, fields } from "../shared/reports";
import { ensure, sql, can, decode, audit } from "./store";
export async function catalog(db: D1Database, u: Row) {
  const keys = Object.keys(masters);
  const all = await db.batch<Row>([
    ...keys.map((k) =>
      sql(
        db,
        "SELECT id,name,status,json_extract(data,'$.delay') delay,json_extract(data,'$.account') account FROM " +
          table[k] +
          " ORDER BY name",
      ),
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
  outgoing: "sales",
  profit: "sales",
  cancelled: "history",
};
const keyField = (k: string) => "json_extract(data,'$." + k + "')";
export async function list(db: D1Database, u: Row, kind: string, f: Row) {
  const k = paths[kind] || kind;
  ensure(
    Object.hasOwn(table, k) &&
      !["settings", "grade", "customer", "warranty", "reservations"].includes(
        k,
      ),
    "Modul tidak ditemukan",
    404,
  );
  const exportMode = f.export === "csv" || f.export === "pdf";
  ensure(
    (!adminReports.includes(kind) || u.role === "admin") &&
      (kind !== "account" || can(u, "finance")) &&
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
  if (k === "units")
    where("status NOT IN ('Deleted','SupplierReturn','Archived','Returned')");
  if (k === "returns" && f.direction)
    where(
      "coalesce(json_extract(data,'$.direction'),'Customer')=?",
      param.parse(f.direction),
    );
  if (k === "returns" && f.archive)
    where("status IN ('Approved','Archived','Cancelled')");
  if (k === "warranties" && f.archive)
    where("status!='Active' OR json_extract(data,'$.end')<?", today());
  if (kind === "outgoing" && f.archive) where("status='Paid'");
  if (kind === "outgoing" && f.cancelled)
    where("status IN ('Cancelled','Refunded')");
  if (
    kind === "outgoing" &&
    !f.archive &&
    !f.cancelled &&
    !f.all &&
    !f.status &&
    !f.due &&
    !f.q &&
    !f.report &&
    !f.calendar &&
    !f.dueBefore &&
    !f.from &&
    !f.to
  )
    where("status IN ('Unpaid','Partial')");
  if (k === "sales" && f.due)
    where(
      "status IN ('Unpaid','Partial') AND json_extract(data,'$.balance')>0",
    );
  if (k === "payments" && f.pending)
    where("status='Paid' AND json_extract(data,'$.settles')>?", today());
  if (f.dueBefore && k === "sales")
    where("json_extract(data,'$.due')<=?", z.iso.date().parse(f.dueBefore));
  if (f.endBefore && k === "warranties")
    where("json_extract(data,'$.end')<=?", z.iso.date().parse(f.endBefore));
  if (f.settling && k === "payments")
    where(
      "status='Paid' AND json_extract(data,'$.settles') BETWEEN ? AND ? AND json_extract(data,'$.delay')>0",
      today(),
      days(today(), 1),
    );
  if (f.calendar && ["sales", "payments"].includes(k))
    where(
      keyField(k === "payments" ? "settles" : "due") +
        "=? AND status!='Cancelled'",
      z.iso.date().parse(f.calendar),
    );
  if (kind === "overview") where("status='Available'");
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
    else if (k === "payments")
      where(
        "CASE WHEN status='Paid' AND json_extract(data,'$.settles')>? THEN 'Scheduled' ELSE status END=?",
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
      "account",
      "method",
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
  if (f.selectable && k === "units") where("status='Available'");
  if (f.stock && k === "units")
    where("status IN ('Available','Maintenance','Damaged','Under Inspection')");
  if (f.returnable && k === "units")
    where(
      "status IN ('Available','Maintenance','Damaged','Under Inspection','Transit')",
    );
  const filter =
    " FROM " +
    source +
    (clauses.length ? " WHERE " + clauses.join(" AND ") : "");
  const order = dateField;
  const asc = f.dir === "asc";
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
  const [meta, rows, balances] = await db.batch<Row>([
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
        ",created_at DESC,id DESC LIMIT ? OFFSET ?",
      ...args,
      size,
      (page - 1) * size,
    ),
    ...(k === "account"
      ? [
          sql(
            db,
            `SELECT json_extract(data,'$.account') account, sum(CASE WHEN json_extract(data,'$.settles')>? THEN 0 ELSE json_extract(data,'$.amount') END) amount,sum(CASE WHEN json_extract(data,'$.settles')>? THEN json_extract(data,'$.amount') ELSE 0 END) pending FROM payments WHERE status!='Cancelled' GROUP BY 1`,
            today(),
            today(),
          ),
        ]
      : []),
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
    if (k === "account") {
      const b = balances.results.find((x) => x.account === data.id);
      data.bankBalance = (b?.amount || 0) + (data.opening || 0);
      data.pending = b?.pending || 0;
    }
    if (k === "payments" && data.status === "Paid" && data.settles > today())
      data.status = "Scheduled";
    if (k === "returns") data.direction ??= "Customer";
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
        "SELECT business_date date,sum(json_extract(data,'$.total')) total,sum(json_extract(data,'$.profit')) profit,sum(json_extract(data,'$.quantity')-coalesce(json_extract(data,'$.returned'),0)) n FROM sales WHERE status!='Cancelled' AND business_date BETWEEN ? AND ? GROUP BY business_date",
      ),
      q(
        "SELECT business_date date,count(*) n FROM returns WHERE status!='Cancelled' AND business_date BETWEEN ? AND ? GROUP BY business_date",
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

export async function alerts(db: D1Database) {
  const day = today(),
    soon = days(day, 7);
  const [row] = await db.batch<Row>([
    sql(
      db,
      `SELECT
 (SELECT count(*) FROM inventory_units WHERE status='Transit') transit,
 (SELECT count(*) FROM returns WHERE status='Pending') pending,
 (SELECT count(*) FROM warranty_records WHERE status='Active' AND json_extract(data,'$.end') BETWEEN ? AND ?) warranty,
 (SELECT count(*) FROM sales WHERE status IN ('Unpaid','Partial') AND json_extract(data,'$.balance')>0 AND json_extract(data,'$.due')<=?) due,
 (SELECT count(*) FROM payments WHERE status='Paid' AND json_extract(data,'$.delay')>0 AND json_extract(data,'$.settles') BETWEEN ? AND ?) settling`,
      day,
      soon,
      soon,
      day,
      days(day, 1),
    ),
  ]);
  return { ...row.results[0], soon };
}
export async function calendar(
  db: D1Database,
  u: Row,
  month: string | undefined,
) {
  const day = today(),
    start = z.iso.date().parse((month || day.slice(0, 7)) + "-01"),
    end = days(start, 32).slice(0, 7) + "-01";
  const now = day.slice(0, 7) + "-01",
    prev = days(now, -1).slice(0, 7) + "-01",
    cutoff = Math.min(+day.slice(-2), +days(now, -1).slice(-2));
  const [sales, dues, cash] = await db.batch<Row>([
    sql(
      db,
      `SELECT substr(business_date,1,7) month,sum(json_extract(data,'$.total')) amount FROM sales WHERE status!='Cancelled' AND business_date BETWEEN ? AND ? AND (business_date>=? OR business_date<=?) GROUP BY 1`,
      prev,
      day,
      now,
      days(prev, cutoff - 1),
    ),
    sql(
      db,
      `SELECT json_extract(data,'$.due') day,sum(json_extract(data,'$.balance')) due FROM sales WHERE status IN ('Unpaid','Partial') AND json_extract(data,'$.due')>=? AND json_extract(data,'$.due')<? GROUP BY 1`,
      start,
      end,
    ),
    ...(can(u, "finance")
      ? [
          sql(
            db,
            `SELECT json_extract(data,'$.settles') day,sum(max(json_extract(data,'$.amount'),0)) income,sum(max(-json_extract(data,'$.amount'),0)) expense FROM payments WHERE status!='Cancelled' AND json_extract(data,'$.account') IS NOT NULL AND json_extract(data,'$.settles')>=? AND json_extract(data,'$.settles')<? GROUP BY 1`,
            start,
            end,
          ),
        ]
      : []),
  ]);
  const amount = (date: string) =>
    sales.results.find((r) => r.month === date.slice(0, 7))?.amount || 0;
  return {
    current: amount(now),
    previous: amount(prev),
    start,
    end,
    dues: dues.results,
    cash: cash?.results || [],
  };
}

export async function financial(db: D1Database, u: Row, f: Row) {
  ensure(
    can(u, "finance"),
    "Akses laporan keuangan khusus akun Master.",
    403,
  );
  const a = f.from ? z.iso.date().parse(f.from) : "0001-01-01",
    b = f.to ? z.iso.date().parse(f.to) : today();
  ensure(a <= b, "Tanggal akhir mendahului tanggal awal.");
  const canFinance = can(u, "finance");
  const [
    salesAgg,
    incomingAgg,
    payPeriod,
    returnAgg,
    accountsRes,
    acctMovements,
    receivablesRes,
    inventoryRes,
    monthlyRes,
  ] = await db.batch<Row>([
    sql(
      db,
      `SELECT
        count(*) AS txCount,
        coalesce(sum(json_extract(data,'$.subtotal')),0) AS grossSales,
        coalesce(sum(json_extract(data,'$.discount')),0) AS discount,
        coalesce(sum(json_extract(data,'$.fees')),0) AS fees,
        coalesce(sum(json_extract(data,'$.refund')),0) AS refund,
        coalesce(sum(json_extract(data,'$.total')),0) AS netSales,
        coalesce(sum(json_extract(data,'$.cost')),0) AS cogs,
        coalesce(sum(json_extract(data,'$.profit')),0) AS grossProfit,
        coalesce(sum(json_extract(data,'$.quantity')-coalesce(json_extract(data,'$.returned'),0)),0) AS unitsSold
      FROM sales
      WHERE status!='Cancelled' AND business_date BETWEEN ? AND ?`,
      a,
      b,
    ),
    sql(
      db,
      `SELECT
        count(*) AS count,
        coalesce(sum(json_extract(data,'$.quantity')),0) AS units,
        coalesce(sum(json_extract(data,'$.amount')),0) AS amount
      FROM stock_in_transactions
      WHERE status='Final' AND business_date BETWEEN ? AND ?`,
      a,
      b,
    ),
    sql(
      db,
      `SELECT
        coalesce(sum(CASE WHEN json_extract(data,'$.amount')>0 THEN json_extract(data,'$.amount') ELSE 0 END),0) AS cashIn,
        coalesce(sum(CASE WHEN json_extract(data,'$.amount')<0 THEN -json_extract(data,'$.amount') ELSE 0 END),0) AS cashOut
      FROM payments
      WHERE status!='Cancelled' AND json_extract(data,'$.account') IS NOT NULL AND business_date BETWEEN ? AND ?`,
      a,
      b,
    ),
    sql(
      db,
      `SELECT
        coalesce(sum(CASE WHEN coalesce(json_extract(data,'$.direction'),'Customer')='Customer' THEN 1 ELSE 0 END),0) AS customerCount,
        coalesce(sum(CASE WHEN json_extract(data,'$.direction')='Supplier' THEN 1 ELSE 0 END),0) AS supplierCount,
        coalesce(sum(CASE WHEN json_extract(data,'$.direction')='Supplier' THEN coalesce(json_extract(data,'$.refund'),0) ELSE 0 END),0) AS supplierRefund
      FROM returns
      WHERE status!='Cancelled' AND business_date BETWEEN ? AND ?`,
      a,
      b,
    ),
    sql(db, "SELECT * FROM bank_accounts ORDER BY name"),
    sql(
      db,
      `SELECT
        json_extract(data,'$.account') AS account,
        coalesce(sum(CASE WHEN json_extract(data,'$.settles')<=? THEN json_extract(data,'$.amount') ELSE 0 END),0) AS settled,
        coalesce(sum(CASE WHEN json_extract(data,'$.settles')>? THEN json_extract(data,'$.amount') ELSE 0 END),0) AS pending
      FROM payments
      WHERE status!='Cancelled' AND json_extract(data,'$.account') IS NOT NULL
      GROUP BY 1`,
      b,
      b,
    ),
    sql(
      db,
      `SELECT
        count(*) AS count,
        coalesce(sum(json_extract(data,'$.balance')),0) AS amount
      FROM sales
      WHERE status IN ('Unpaid','Partial') AND json_extract(data,'$.balance')>0`,
    ),
    sql(
      db,
      `SELECT status, count(*) AS count, coalesce(sum(cost),0) AS value
      FROM inventory_units
      WHERE status IN ('Available','Maintenance','Transit','Under Inspection','Damaged')
      GROUP BY status`,
    ),
    sql(
      db,
      `SELECT
        substr(business_date,1,7) AS month,
        count(*) AS txCount,
        coalesce(sum(json_extract(data,'$.quantity')-coalesce(json_extract(data,'$.returned'),0)),0) AS unitsSold,
        coalesce(sum(json_extract(data,'$.cost')),0) AS totalCost,
        coalesce(sum(json_extract(data,'$.total')),0) AS totalSales,
        coalesce(sum(json_extract(data,'$.profit')),0) AS grossProfit
      FROM sales
      WHERE status!='Cancelled' AND business_date BETWEEN ? AND ?
      GROUP BY 1
      ORDER BY 1 DESC`,
      a,
      b,
    ),
  ]);

  const s = salesAgg.results[0] || {};
  const inc = incomingAgg.results[0] || {};
  const pay = payPeriod.results[0] || {};
  const ret = returnAgg.results[0] || {};
  const movMap = new Map(
    acctMovements.results.map((r: Row) => [r.account, r]),
  );
  const accounts = accountsRes.results.map((r: Row) => {
    const d = decode(r);
    const m = movMap.get(d.id);
    const opening = d.opening || 0;
    const balance = opening + (m?.settled || 0);
    const pending = m?.pending || 0;
    return {
      id: d.id,
      name: d.name,
      status: d.status,
      opening,
      balance,
      pending,
    };
  });

  const cashTotal = accounts.reduce((n, x) => n + x.balance, 0);
  const pendingSettlement = accounts.reduce((n, x) => n + x.pending, 0);
  const openingCapital = accounts.reduce((n, x) => n + x.opening, 0);
  const receivables = receivablesRes.results[0]?.amount || 0;
  const receivablesCount = receivablesRes.results[0]?.count || 0;

  const invByStatus = Object.fromEntries(
    inventoryRes.results.map((r: Row) => [
      r.status,
      { count: r.count || 0, value: r.value || 0 },
    ]),
  );
  const inventoryReady = invByStatus.Available?.value || 0;
  const inventoryOther =
    (invByStatus.Maintenance?.value || 0) +
    (invByStatus.Transit?.value || 0) +
    (invByStatus["Under Inspection"]?.value || 0) +
    (invByStatus.Damaged?.value || 0);
  const inventoryTotal = inventoryReady + inventoryOther;
  const inventoryUnits = inventoryRes.results.reduce(
    (n, r: Row) => n + (r.count || 0),
    0,
  );

  const totalAssets =
    cashTotal + pendingSettlement + receivables + inventoryTotal;
  const retainedEarnings = totalAssets - openingCapital;

  const netSales = s.netSales || 0;
  const cogs = canFinance ? s.cogs || 0 : 0;
  const grossProfit = canFinance ? s.grossProfit || 0 : 0;
  const margin =
    canFinance && netSales > 0 ? Math.round((grossProfit / netSales) * 1000) / 10 : 0;

  return {
    from: f.from || "",
    to: b,
    canFinance,
    incomeStatement: {
      txCount: s.txCount || 0,
      unitsSold: s.unitsSold || 0,
      grossSales: s.grossSales || 0,
      discount: s.discount || 0,
      fees: s.fees || 0,
      refund: s.refund || 0,
      netSales,
      cogs,
      grossProfit,
      margin,
      purchases: inc.amount || 0,
      purchaseUnits: inc.units || 0,
      cashIn: pay.cashIn || 0,
      cashOut: pay.cashOut || 0,
      customerReturns: ret.customerCount || 0,
      supplierReturns: ret.supplierCount || 0,
      supplierRefund: ret.supplierRefund || 0,
    },
    balanceSheet: {
      asOf: b,
      cashTotal,
      pendingSettlement,
      receivables,
      receivablesCount,
      inventoryReady,
      inventoryOther,
      inventoryTotal,
      inventoryUnits,
      totalAssets,
      openingCapital,
      retainedEarnings,
      totalEquity: totalAssets,
      accounts,
      inventoryBreakdown: inventoryRes.results,
    },
    monthlyProfit: monthlyRes.results.map((m: Row) => ({
      month: m.month,
      txCount: m.txCount || 0,
      unitsSold: m.unitsSold || 0,
      totalCost: m.totalCost || 0,
      totalSales: m.totalSales || 0,
      grossProfit: m.grossProfit || 0,
      margin:
        m.totalSales > 0
          ? Math.round(((m.grossProfit || 0) / m.totalSales) * 1000) / 10
          : 0,
    })),
  };
}
