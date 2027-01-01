import { photos } from "./photos";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { session, login, logout, digest, token, type App } from "./auth";
import { ensure, Problem, sql, audit, Tx, can, json, type Env } from "./store";
import { list, catalog, dashboard, alerts, calendar, financial } from "./read";
import { command } from "./inventory";
import { type Row } from "../shared/meta";
const app = new Hono<App>().basePath("/api");
app.get("/invoice/:token", async (c) => {
  const token = z.uuid().parse(c.req.param("token"));
  const row = await sql(
    c.env.DB,
    "SELECT l.pdf,l.sale_id FROM invoice_links l JOIN sales s ON s.id=l.sale_id AND s.version=l.sale_version WHERE l.token_hash=? AND l.expires>? AND s.status!='Cancelled'",
    digest(token),
    Date.now(),
  ).first<Row>();
  if (!row)
    return c.text(
      "Tautan sudah tidak aktif. Minta invoice terbaru ke toko.",
      404,
    );
  return new Response(new Uint8Array(row.pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'attachment; filename="' + row.sale_id + '.pdf"',
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy": "sandbox",
      "x-robots-tag": "noindex",
    },
  });
});
app.onError((e, c) => {
  if (e instanceof Problem)
    return c.json({ error: e.message }, e.status as 400);
  if (e instanceof z.ZodError)
    return c.json(
      {
        error:
          "Periksa " +
          e.issues[0].path.join(" · ") +
          ". " +
          e.issues[0].message,
      },
      400,
    );
  if (e instanceof RangeError) return c.json({ error: e.message }, 400);
  if (e instanceof SyntaxError)
    return c.json({ error: "Format tidak valid." }, 400);
  if (
    /IMEI|unique constraint failed: inventory_units|trade_imei/i.test(e.message)
  )
    return c.json({ error: "IMEI atau nomor seri sudah terdaftar." }, 409);
  if (/constraint|assertions|conflict/i.test(e.message))
    return c.json(
      {
        error:
          "Data berubah atau sudah terdaftar. Muat ulang dan periksa pilihan.",
      },
      409,
    );
  console.error(e.name, e.message.slice(0, 170));
  return c.json({ error: "Operasi tidak dapat diproses. Coba lagi." }, 500);
});
app.use(
  "*",
  bodyLimit({
    maxSize: 4 * 1024 * 1024,
    onError: (c) => c.json({ error: "File terlalu besar." }, 413),
  }),
);
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  if (c.req.method !== "GET") {
    const origin = c.req.header("origin");
    ensure(
      (!origin || origin === new URL(c.req.url).origin) &&
        c.req.header("x-istore") === "1",
      "Permintaan lintas situs ditolak.",
      403,
    );
  }
  if (c.req.path !== "/api/login") {
    const u = await session(c);
    ensure(u, "Masuk untuk melanjutkan.", 401);
    c.set("user", u);
  }
  await next();
});
app.post("/login", login);
app.post("/logout", logout);
app.get("/session", (c) => c.json({ user: c.get("user") }));
app.get("/catalog", async (c) =>
  c.json(await catalog(c.env.DB, c.get("user"))),
);
app.get("/search", async (c) => {
  const term = z.string().trim().min(1).max(100).parse(c.req.query("q"));
  const db = c.env.DB;
  const data = await db.batch<Row>([
    sql(
      db,
      "SELECT u.id, u.imei, m.name FROM inventory_units u JOIN iphone_models m ON m.id=u.model_id WHERE u.status!='Deleted' AND (instr(u.imei,?) OR instr(u.imei2,?) OR instr(lower(m.name||u.id||coalesce(u.serial,'')),lower(?))) ORDER BY u.created_at DESC LIMIT 4",
      term,
      term,
      term,
    ),
    sql(
      db,
      "SELECT id,json_extract(data,'$.customerName') name FROM sales WHERE instr(lower(id||data),lower(?)) ORDER BY created_at DESC LIMIT 3",
      term,
    ),
    ...["suppliers"].map((t) =>
      sql(
        db,
        "SELECT id,name FROM " +
          t +
          " WHERE instr(lower(name||coalesce(json_extract(data,'$.phone'),'')),lower(?)) LIMIT 3",
        term,
      ),
    ),
  ]);
  return c.json({
    matches: data.flatMap((v, i) =>
      v.results.map((r) => ({
        ...r,
        kind: ["units", "sales", "supplier"][i],
      })),
    ),
  });
});
app.get("/sessions", async (c) => {
  const result = await sql(
    c.env.DB,
    "SELECT count(*) n FROM sessions WHERE user_id=? AND expires>?",
    c.get("user").id,
    Date.now(),
  ).first();
  return c.json(result);
});
app.post("/sessions/revoke", async (c) => {
  const u = c.get("user"),
    db = c.env.DB;
  await db.batch([
    sql(
      db,
      "DELETE FROM sessions WHERE user_id=? AND token_hash<>?",
      u.id,
      token(c),
    ),
    audit(db, u.id, "auth", "revoke", u.id),
  ]);
  return c.json({ ok: true });
});
app.get("/alerts", async (c) => c.json(await alerts(c.env.DB)));
app.get("/calendar", async (c) =>
  c.json(await calendar(c.env.DB, c.get("user"), c.req.query("month"))),
);
app.get("/revision", async (c) =>
  c.json(
    await sql(
      c.env.DB,
      "SELECT max(id) revision FROM audit_logs WHERE action NOT IN ('export','login','logout','login_failed')",
    ).first(),
  ),
);
app.get("/dashboard", async (c) =>
  c.json(await dashboard(c.env.DB, c.get("user"), c.req.query())),
);
app.get("/financial", async (c) =>
  c.json(await financial(c.env.DB, c.get("user"), c.req.query())),
);
app.get("/list/:key", async (c) =>
  c.json(
    await list(c.env.DB, c.get("user"), c.req.param("key"), c.req.query()),
  ),
);
app.post("/command", async (c) => {
  const key = z.uuid().parse(c.req.header("Idempotency-Key")),
    p = z
      .object({ action: z.string().max(32) })
      .loose()
      .parse(await c.req.json());
  const db = c.env.DB,
    user = c.get("user"),
    hash = digest(json(p));
  async function replay() {
    const old = await sql(
      db,
      "SELECT * FROM requests WHERE id=?",
      key,
    ).first<Row>();
    if (old) {
      ensure(
        old.user_id === user.id && old.digest === hash,
        "Kunci permintaan telah digunakan.",
        409,
      );
      return JSON.parse(old.result);
    }
  }
  const cached = await replay();
  if (cached) return c.json(cached);
  try {
    const tx = new Tx(c.env, user, p.action);
    const result = await command(tx, p);
    await tx.commit(key, hash, result);
    return c.json(result);
  } catch (error) {
    const existing = await replay();
    if (existing) return c.json(existing);
    throw error;
  }
});
app.post("/invoice-link/:id", async (c) => {
  const u = c.get("user");
  ensure(can(u, "operations"), "Akses ditolak.", 403);
  const id = c.req.param("id"),
    version = z.coerce.number().int().positive().parse(c.req.query("version"));
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  ensure(
    bytes.length < 1500000 &&
      new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-",
    "PDF tidak valid atau terlalu besar.",
  );
  const key = crypto.randomUUID(),
    expires = Date.now() + 7 * 86400000;
  const result = await c.env.DB.batch([
    sql(
      c.env.DB,
      "INSERT INTO invoice_links(token_hash,sale_id,sale_version,expires,pdf) SELECT ?,id,version,?,? FROM sales WHERE id=? AND version=? AND status!='Cancelled'",
      digest(key),
      expires,
      bytes,
      id,
      version,
    ),
    audit(c.env.DB, u.id, "sales", "share", id),
  ]);
  ensure(result[0].meta.changes, "Invoice berubah. Muat ulang dahulu.", 409);
  return c.json({ path: "/api/invoice/" + key });
});
app.post("/invoice-export", async (c) => {
  const { id, mode } = z
    .object({ id: z.string().max(64), mode: z.enum(["print", "pdf"]) })
    .parse(await c.req.json());
  ensure(
    await sql(c.env.DB, "SELECT id FROM sales WHERE id=?", id).first(),
    "Invoice tidak ditemukan.",
    404,
  );
  await audit(c.env.DB, c.get("user").id, "sales", "export", id, undefined, {
    mode,
  }).run();
  return c.json({ ok: true });
});
app.post("/photos", async (c) => {
  const u = c.get("user");
  ensure(can(u, "operations"), "Akses ditolak.", 403);
  const bytes = new Uint8Array(await c.req.arrayBuffer()),
    mime = c.req.header("Content-Type");
  const sig = (s: string, start = 0) =>
    [...s].every((v, i) => bytes[start + i] === v.charCodeAt(0));
  ensure(
    bytes.length > 20 &&
      ((mime === "image/jpeg" &&
        sig("\xff\xd8\xff") &&
        bytes.at(-2) === 255 &&
        bytes.at(-1) === 217) ||
        (mime === "image/png" && sig("\x89PNG\r\n\x1a\n") && sig("IHDR", 12)) ||
        (mime === "image/webp" && sig("RIFF") && sig("WEBP", 8))),
    "Gunakan foto JPEG, PNG, atau WebP yang valid.",
  );
  const key = "photo-" + crypto.randomUUID();
  await photos(c.env).put(key, bytes, { httpMetadata: { contentType: mime } });
  await audit(c.env.DB, u.id, "photos", "upload", key).run();
  return c.json({ key });
});
app.get("/photos/:key", async (c) => {
  const key = c.req.param("key");
  ensure(/^photo-[a-f0-9-]{36}$/.test(key), "Nama foto salah.");
  const item = await photos(c.env).get(key);
  ensure(item, "Foto tidak ditemukan.", 404);
  return new Response(item.body, {
    headers: {
      "Content-Type":
        item.httpMetadata?.contentType || "application/octet-stream",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=600",
    },
  });
});
app.notFound((c) => c.json({ error: "Rute tidak ditemukan." }, 404));
export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env) {
    await sql(
      env.DB,
      "DELETE FROM invoice_links WHERE expires<=?",
      Date.now(),
    ).run();
  },
};
