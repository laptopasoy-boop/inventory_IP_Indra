import { passwordHash } from "../shared/password.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { getPlatformProxy } from "wrangler";
import { randomBytes, pbkdf2Sync } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";

import { today, days } from "../shared/meta.ts";

import { reportNames } from "../shared/reports.ts";
function device(i) {
  return {
    model: "iphone_models-0",
    capacity: "capacities-0",
    color: "colors-0",
    type: "iphone_types-0",
    grade: "unit_grades-0",
    condition: "conditions-0",
    warranty: "warranty_types-0",
    location: "storage_locations-0",
    imei: String(i).padStart(15, "0"),
    imei2: "1" + String(i).padStart(14, "0"),
    battery: 90,
    cost: 4500000,
    recommended: 5000000,
  };
}

test("Worker dan D1/R2 terisolasi", async (t) => {
  mkdirSync(".local", { recursive: true });
  await build({
    entryPoints: ["worker/index.ts"],
    platform: "node",
    format: "esm",
    bundle: true,
    outfile: ".local/test-worker.mjs",
  });
  const { default: worker } = await import("../.local/test-worker.mjs");
  const { env, dispose } = await getPlatformProxy({ persist: false });
  t.after(dispose);
  const db = env.DB;
  const pass = randomBytes(18).toString("hex"),
    salt = randomBytes(16).toString("hex"),
    hash =
      salt + "." + pbkdf2Sync(pass, salt, 600000, 32, "sha256").toString("hex");
  for (const file of readdirSync("migrations").sort()) {
    const statements = readFileSync("migrations/" + file, "utf8")
      .split(/;\s*(?=CREATE|INSERT|PRAGMA|DROP|ALTER|UPDATE|$)/g)
      .map((x) => x.trim())
      .filter(Boolean);
    for (const line of statements) await db.prepare(line).run();
  }
  await db
    .prepare(
      "INSERT INTO users(id,username,password_hash,role,status,data) VALUES('u','admin',?,'admin','Active','{}')",
    )
    .bind(hash)
    .run();
  for (const k of [
    "iphone_models",
    "capacities",
    "colors",
    "iphone_types",
    "unit_grades",
    "conditions",
    "storage_locations",
    "payment_methods",
    "bank_accounts",
    "warranty_types",
    "return_reasons",
    "adjustment_reasons",
  ]) {
    for (let i = 0; i < 14; i++)
      await db
        .prepare(
          "INSERT INTO " +
            k +
            "(id,created_by,data,status) VALUES(?,'u',?,'Active')",
        )
        .bind(k + "-" + i, JSON.stringify({ name: k + i, duration: 30 }))
        .run();
  }
  function client() {
    let cookie = "";
    async function req(
      path,
      obj,
      key = crypto.randomUUID(),
      mime = "application/json",
    ) {
      const res = await worker.fetch(
        new Request("https://istore.test/api/" + path, {
          headers: {
            cookie,
            origin: "https://istore.test",
            "Content-Type": mime,
            "X-iStore": "1",
            "Idempotency-Key": key,
          },
          method: obj ? "POST" : "GET",
          body: obj && mime === "application/json" ? JSON.stringify(obj) : obj,
        }),
        env,
      );
      cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      const data =
        mime === "image/get" ? await res.arrayBuffer() : await res.json();
      if (!res.ok)
        throw Object.assign(new Error(path + " " + data.error), {
          status: res.status,
        });
      return data;
    }
    return {
      req,
      run: (action, data, key) => req("command", { ...data, action }, key),
      login: (username = "admin", password = pass) =>
        req("login", { username, password }),
      rows: async (k, f = "") =>
        (await req("list/" + k + "?size=100&" + f)).rows,
    };
  }
  const { req, login, run, rows } = client(),
    other = client(),
    staff = client(),
    bad = (status) => (e) => e.status === status;
  await assert.rejects(req("catalog"), bad(401));
  await assert.rejects(login("admin", pass + "1"), bad(401));
  await login();
  // Verify production login using the same derivation as remote initialization.
  const pepper = randomBytes(32).toString("hex");
  const hashV2 = passwordHash(pass, pepper);
  await db
    .prepare("UPDATE users SET password_hash=? WHERE id='u'")
    .bind(hashV2)
    .run();
  env.ISTORE_PEPPER = randomBytes(32).toString("hex");
  await assert.rejects(other.login(), bad(401));
  env.ISTORE_PEPPER = pepper;
  await other.login();
  await run("user", {
    username: "cashier",
    role: "staff",
    active: true,
    name: "QA",
    password: pass,
    override: ["operations"],
  });
  await staff.login("cashier");
  await assert.rejects(staff.rows("users"), bad(403));
  await assert.rejects(staff.rows("audit"), bad(403));
  await assert.rejects(staff.rows("units", "export=pdf"), bad(403));
  await assert.rejects(staff.run("approve", { accept: true }), bad(403));
  const supplier = (
    await run("master", { kind: "supplier", name: "PT Uji", phone: "080" })
  ).id;
  await run("master", {
    kind: "supplier",
    id: supplier,
    name: "PT Uji Baru",
    phone: "080",
    version: 1,
  });
  assert.equal((await rows("supplier"))[0].name, "PT Uji Baru");
  const customer = { customerName: "Tamu", phone: "08123456789" };
  const img = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2o0AAAAAASUVORK5CYII=",
    "base64",
  );
  const { key: photo } = await req("photos", img, undefined, "image/png");
  assert.deepEqual(
    Buffer.from(
      await req("photos/" + photo, undefined, undefined, "image/get"),
    ),
    img,
  );
  await assert.rejects(
    req("photos", Buffer.from("invalid"), undefined, "image/png"),
    bad(400),
  );
  const date = today(),
    batch = {
      date,
      supplier,
      items: [
        { ...device(1), photo },
        device(2),
        device(3),
        device(4),
        device(5),
      ],
    };
  const key = crypto.randomUUID(),
    first = await run("receive", batch, key);
  assert.deepEqual(await run("receive", batch, key), first);
  await assert.rejects(
    run("receive", {
      ...batch,
      items: [device(6), { ...device(7), imei: device(1).imei2 }],
    }),
    bad(409),
  );
  assert.equal((await rows("units")).length, 5);
  let [u, v, w, x, y] = await rows("units", "sort=imei&dir=asc");
  assert.ok(u.imei);
  await run("editUnit", { ...u, battery: 100 });
  assert.equal((await rows("units", "q=" + u.imei2))[0].battery, 100);
  const sell = {
    ...customer,
    due: date,
    date,
    items: [{ unit: u.id, price: 9000000 }],
    payments: [
      { method: "payment_methods-0", amount: 1000000 },
      { method: "payment_methods-1", amount: 2000000 },
    ],
    discount: 50000,
    fees: 10000,
  };
  await assert.rejects(run("sell", { ...sell, due: days(date, -1) }));
  const race = await Promise.allSettled([
    run("sell", sell),
    other.run("sell", sell),
  ]);
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await rows("sales")).length, 1);
  assert((await req("search?q=" + u.imei)).matches.some((r) => r.id === u.id));
  assert.equal((await req("sessions")).n, 2);
  const sale = (await rows("sales"))[0];
  assert.equal(sale.cost, u.cost);
  assert.equal(sale.profit, 8960000 - u.cost);
  assert.equal(sale.status, "Partial");
  assert.equal(sale.balance, 5960000);
  assert.equal(sale.due, date);
  assert.equal((await req("alerts")).due, 1);
  assert.equal((await rows("outgoing", "due=1&calendar=" + date)).length, 1);
  assert.equal(
    (await req("calendar?month=" + date.slice(0, 7))).dues[0].due,
    sale.balance,
  );
  assert.ok((await req("revision")).revision);
  await assert.rejects(req("calendar?month=2025-13"));
  await assert.rejects(
    run("sell", {
      ...sell,
      items: [{ unit: v.id, price: 1000000 }, ...sell.items],
    }),
  );
  assert.equal((await rows("units", "q=" + v.imei))[0].status, "Available");
  await run("payment", {
    id: sale.id,
    version: 1,
    date,
    amount: sale.balance,
    method: "payment_methods-0",
  });
  assert.equal((await rows("sales"))[0].status, "Paid");
  assert.equal((await req("alerts")).due, 0);
  await run("void", { id: sale.id, version: 2, note: "Uji batal" });
  assert.equal((await rows("units", "q=" + u.imei))[0].status, "Available");
  assert((await rows("payments")).every((p) => p.status === "Cancelled"));
  const sale2 = await run("sell", sell);
  const ret = await run("return", {
    id: sale2.id,
    version: 1,
    unit: u.id,
    note: "Cek kamera",
    condition: "conditions-1",
    refund: 3000000,
    returnReason: "return_reasons-0",
  });
  await run("acceptReturn", {
    id: ret.id,
    version: 1,
    target: "Available",
    note: "Lolos",
  });
  const count = await run("count", {
    location: v.location,
    date,
    scans: [v.imei2],
    final: false,
  });
  await run("count", {
    location: v.location,
    date,
    scans: [v.imei2],
    final: true,
    id: count.id,
    version: 1,
  });
  assert.equal((await rows("lines", "status=Kurang")).length, 4);
  assert.equal((await rows("units", "status=Available")).length, 5);
  const correction = await staff.run("adjust", {
    unit: w.id,
    reason: "adjustment_reasons-1",
    note: "LCD",
    target: "Damaged",
  });
  await run("approve", { id: correction.id, version: 1, accept: true });
  await run("transfer", {
    units: [v.id],
    date,
    destination: "storage_locations-1",
  });
  assert.equal((await rows("units", "location=storage_locations-1")).length, 1);
  await assert.rejects(run("reserve", { unit: x.id }));
  const extra = await run("receive", {
    date,
    supplier,
    items: [device(9), device(10)],
  });
  await run("cancelIn", { ...extra, version: 1, note: "Koreksi" });
  assert.equal((await rows("units")).length, 5);
  const tradeSale = await run("sell", {
    ...customer,
    date,
    items: [{ unit: y.id, price: 5000000, end: days(date, 30) }],
    payments: [],
    trade: {
      model: "iphone_models-1",
      condition: "conditions-1",
      value: 1000000,
      imei: device(8).imei,
    },
  });
  const tr = (await rows("trades"))[0];
  await run("acceptTrade", { ...device(8), supplier, id: tr.id, version: 1 });
  const warranty = (await rows("warranties", "sale=" + tradeSale.id))[0];
  await run("claim", { id: warranty.id, version: 1, note: "Cek baterai" });
  assert.equal((await rows("claims")).length, 1);
  assert.equal((await rows("units", "to=" + days(date, -1))).length, 0);
  for (const kind of Object.keys(reportNames))
    await rows(kind, "from=" + date + "&to=" + date);
  assert(!JSON.stringify(await rows("audit")).includes(hash));
  await assert.rejects(db.prepare("UPDATE audit_logs SET action='test'").run());
  const dashboard = await req("dashboard?from=" + date + "&to=" + date);
  assert.equal(dashboard.series[0].total, 5000000);
  // Inventory may be registered before arrival. Four digits are a label, not a unique key.
  const draft = { model: "iphone_models-1", color: "colors-1" };
  await assert.rejects(run("receive", { items: [{ ...draft, battery: 101 }] }));
  await assert.rejects(run("receive", { items: [{ ...draft, imei: "012" }] }));
  const intake = await run("receive", {
    items: [draft, { ...draft, imei: "0001" }, { ...draft, imei: "0001" }],
  });
  const [transit, second, third] = await rows("units", "receipt=" + intake.id);
  assert.equal(transit.status, "Transit");
  assert.equal(transit.date, "");
  const sellDraft = {
    date,
    ...customer,
    payments: [],
    items: [{ unit: transit.id, price: 1000 }],
  };
  await assert.rejects(run("sell", sellDraft));
  const account = (
    await run("master", {
      kind: "account",
      name: "Rekening uji",
      opening: 5000,
    })
  ).id;
  const bank = async () => (await rows("account", "q=" + account))[0];
  const method = (
    await run("master", { kind: "method", name: "PayLater", delay: 1, account })
  ).id;
  await run("editUnit", {
    ...transit,
    date,
    stage: "Available",
    battery: 100,
    cost: 700,
    recommended: 1200,
  });
  await run("editUnit", { ...second, date, stage: "Maintenance", cost: 700 });
  await run("editUnit", { ...third, date, stage: "Available", cost: 700 });
  const invoice = await run("sell", {
    ...sellDraft,
    payments: [{ method, amount: 300 }],
  });
  const invoiceRows = async () =>
    (await rows("outgoing", "q=" + invoice.id))[0];
  assert.equal((await invoiceRows()).balance, 700);
  assert.equal((await rows("warranties", "sale=" + invoice.id)).length, 0);
  assert.equal((await bank()).pending, 300);
  assert.equal((await bank()).bankBalance, 5000);
  const payment = (await rows("payments", "sale=" + invoice.id))[0];
  assert.equal(payment.status, "Scheduled");
  assert.equal(payment.settles, days(date, 1));
  assert.ok((await req("alerts")).settling >= 1);
  assert.ok(
    (await rows("payments", "settling=1")).some((p) => p.id === payment.id),
  );
  await run("editPayment", {
    ...payment,
    method,
    account,
    amount: 400,
    delay: 0,
  });
  assert.equal((await bank()).bankBalance, 5400);
  await run("payment", {
    id: invoice.id,
    version: 2,
    date,
    account,
    method,
    amount: 600,
    delay: 0,
  });
  assert.equal((await invoiceRows()).balance, 0);
  assert.equal((await bank()).bankBalance, 6000);
  const pdf = Buffer.from("%PDF-1.4\n%%EOF");
  const link = await req(
    "invoice-link/" + invoice.id + "?version=3",
    pdf,
    undefined,
    "application/pdf",
  );
  const getPdf = () =>
    worker.fetch(new Request("https://istore.test" + link.path), env);
  assert.deepEqual(Buffer.from(await (await getPdf()).arrayBuffer()), pdf);
  await run("editSale", {
    id: invoice.id,
    version: 3,
    customerName: "Uji",
    phone: "08112345678",
  });
  assert.equal((await getPdf()).status, 404);
  const retId = (
    await run("return", {
      id: invoice.id,
      version: 4,
      date,
      account,
      unit: transit.id,
      refund: 1000,
      note: "Cek",
    })
  ).id;
  assert.equal((await bank()).bankBalance, 5000);
  await run("acceptReturn", {
    id: retId,
    version: 1,
    target: "Archived",
    note: "Simpan saja",
  });
  assert.equal((await rows("units", "q=" + transit.id)).length, 0);
  await run("acceptReturn", {
    id: retId,
    version: 2,
    target: "Available",
    note: "Siap",
  });
  assert.equal((await rows("units", "q=" + transit.id))[0].status, "Available");
  const sendBack = await run("supplierReturn", {
    unit: second.id,
    unitVersion: 2,
    date,
    supplier,
    account,
    refund: 600,
    note: "Rusak",
  });
  assert.equal((await rows("units", "q=" + second.id)).length, 0);
  assert.equal((await bank()).bankBalance, 5600);
  await run("cancelReturn", { ...sendBack, version: 1, note: "Batal" });
  assert.equal((await bank()).bankBalance, 5000);
  assert.equal(
    (await rows("units", "q=" + second.id))[0].status,
    "Maintenance",
  );
  const exchange = await run("sell", {
    ...sellDraft,
    items: [{ unit: third.id, price: 1000, end: date }],
    trade: { model: draft.model, value: 1200, account },
  });
  const ex = (await rows("sales", "q=" + exchange.id))[0];
  assert.equal(ex.payout, 200);
  assert.equal(ex.balance, 0);
  assert.equal((await bank()).bankBalance, 4800);
  assert.equal(
    (await rows("warranties", "sale=" + exchange.id))[0].status,
    "Active",
  );
  await run("void", { id: exchange.id, version: 1, note: "Batal" });
  assert.equal((await bank()).bankBalance, 5000);
  const editable = await run("sell", {
    ...sellDraft,
    items: [{ unit: third.id, price: 1000 }],
    payments: [{ method, amount: 500, account, delay: 0 }],
  });
  const edRow = (await rows("sales", "q=" + editable.id))[0];
  assert.equal(edRow.total, 1000);
  assert.equal(edRow.balance, 500);
  await run("editSale", {
    id: edRow.id,
    version: edRow.version,
    customerName: "Pelanggan Baru",
    phone: "08199988877",
    date,
    discount: 100,
    fees: 50,
    note: "Harga disesuaikan",
    items: [{ line: edRow.items[0].line, unit: third.id, price: 1200, end: date }],
  });
  const edAfter = (await rows("sales", "q=" + editable.id))[0];
  assert.equal(edAfter.customerName, "Pelanggan Baru");
  assert.equal(edAfter.total, 1150);
  assert.equal(edAfter.balance, 650);
  assert.equal(edAfter.status, "Partial");
  assert.equal(
    (await rows("outgoing", "q=" + editable.id))[0].total,
    1150,
  );
  assert.equal(
    (await rows("warranties", "sale=" + editable.id))[0].status,
    "Active",
  );
  await run("void", { id: edAfter.id, version: edAfter.version, note: "Selesai uji" });
  assert.equal((await bank()).bankBalance, 5000);
  const inc = (await rows("incoming"))[0];
  if (inc && inc.status === "Final") {
    await run("editReceipt", {
      id: inc.id,
      version: inc.version,
      supplier,
      date,
      note: "Catatan penerimaan diubah",
    });
    assert.equal(
      (await rows("incoming", "q=" + inc.id))[0].note,
      "Catatan penerimaan diubah",
    );
  }
  const extraRec = await run("receive", {
    date,
    supplier,
    items: [
      {
        ...draft,
        imei: "9988",
        baseCost: 8000,
        extraCost: 350,
        extraCostNote: "Ganti baterai + ongkir",
      },
    ],
  });
  assert.equal(extraRec.amount, 8350);
  const extraUnit = (await rows("units", "q=9988"))[0];
  assert.equal(extraUnit.baseCost, 8000);
  assert.equal(extraUnit.extraCost, 350);
  assert.equal(extraUnit.cost, 8350);
  assert.equal(extraUnit.extraCostNote, "Ganti baterai + ongkir");
  await run("cancelIn", {
    id: extraRec.id,
    version: 1,
    note: "Bersihkan data uji",
  });
  const fin = await req("financial?from=" + date + "&to=" + date);
  assert.ok(fin.incomeStatement && fin.balanceSheet);
  assert.equal(fin.balanceSheet.totalAssets, fin.balanceSheet.totalEquity);
  await req("sessions/revoke", {});
  await assert.rejects(other.req("session"), bad(401));
  await req("logout", {});
  await assert.rejects(req("session"), bad(401));
});
