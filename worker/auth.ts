import { passwordHash } from "../shared/password";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Context } from "hono";
import { z } from "zod";
import {
  audit,
  decode,
  ensure,
  name,
  sql,
  uid,
  Tx,
  json,
  type Env,
} from "./store";
import { type Row } from "../shared/meta";
export type App = { Bindings: Env; Variables: { user: Row } };
export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .regex(/^[\w.-]{3,48}$/)
    .toLowerCase(),
  password: z.string().min(1).max(128),
  remember: z.boolean().default(false),
});
export const token = (c: Context<App>) =>
  digest(getCookie(c, "istore_session") || "");
export async function session(c: Context<App>) {
  const result = await sql(
    c.env.DB,
    "SELECT u.id,u.status,u.username,u.role,u.version,u.data FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=? AND expires>? AND u.status='Active'",
    token(c),
    Date.now(),
  ).first();
  if (!result) return null;
  const u = decode(result);
  const roles = await sql(
    c.env.DB,
    "SELECT permission FROM role_permissions WHERE role=?",
    u.role,
  ).all();
  u.permissions = u.override ?? roles.results.map((r) => r.permission);
  return u;
}
export async function login(c: Context<App>) {
  const db = c.env.DB,
    body = loginSchema.parse(await c.req.json());
  const now = Date.now(),
    ip = c.req.header("cf-connecting-ip") || "local";
  const limits = await db.batch<Row>(
    [ip, ip + ":" + body.username].map((k) =>
      sql(
        db,
        "INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING attempts",
        digest(k),
        now + 600000,
        now,
        now,
      ),
    ),
  );
  ensure(
    Number(limits[0].results[0].attempts) <= 60 &&
      Number(limits[1].results[0].attempts) <= 8,
    "Terlalu banyak percobaan. Tunggu 10 menit.",
    429,
  );
  const user = await sql(
    db,
    "SELECT * FROM users WHERE username=?",
    body.username,
  ).first<Row>();
  const test = passwordHash(
    body.password,
    c.env.ISTORE_PEPPER,
    user?.password_hash?.split(".")[0],
  );
  if (
    !user ||
    test.length !== user.password_hash.length ||
    !timingSafeEqual(Buffer.from(test), Buffer.from(user.password_hash)) ||
    user.status !== "Active"
  ) {
    await audit(
      db,
      user?.id || null,
      "auth",
      "login_failed",
      body.username,
    ).run();
    return c.json({ error: "Username atau kata sandi salah." }, 401);
  }
  const secret = randomBytes(32).toString("hex"),
    ttl = body.remember ? 604800 : 28800;
  await db.batch([
    sql(db, "DELETE FROM sessions WHERE expires<=?", now),
    sql(
      db,
      "DELETE FROM login_limits WHERE key=? OR expires<=?",
      digest(ip + ":" + body.username),
      now,
    ),
    sql(
      db,
      "INSERT INTO assertions SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM users WHERE id=? AND version=? AND status='Active')",
      user.id,
      user.version,
    ),
    sql(
      db,
      "INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)",
      digest(secret),
      user.id,
      now + ttl * 1000,
    ),
    audit(db, user.id, "auth", "login", user.id),
  ]);
  setCookie(c, "istore_session", secret, {
    httpOnly: true,
    path: "/",
    sameSite: "Strict",
    secure: new URL(c.req.url).protocol === "https:",
    ...(body.remember ? { maxAge: ttl } : {}),
  });
  return c.json({ ok: true });
}
export async function logout(c: Context<App>) {
  const u = c.get("user");
  await c.env.DB.batch([
    sql(c.env.DB, "DELETE FROM sessions WHERE token_hash=?", token(c)),
    audit(c.env.DB, u.id, "auth", "logout", u.id),
  ]);
  deleteCookie(c, "istore_session", { path: "/" });
  return c.json({ ok: true });
}
export async function saveUser(tx: Tx, p: Row) {
  const { username, role, active, password, override, ...data } = loginSchema
    .pick({ username: true })
    .extend({
      role: z.enum(["admin", "staff"]),
      name,
      active: z.boolean(),
      password: z.string().min(12).max(128).optional(),
      override: z
        .array(z.enum(["operations", "finance", "reports"]))
        .optional(),
    })
    .parse(p);
  const old = p.id ? await tx.get("users", p.id, p.version) : undefined,
    key = old?.id || uid("usr");
  ensure(old || password, "Kata sandi minimal 12 karakter.");
  ensure(
    tx.actor.id !== key || (active && role === "admin"),
    "Akun Anda harus tetap aktif sebagai administrator.",
  );
  const status = active ? "Active" : "Inactive",
    info = { ...data, override: role === "admin" ? undefined : override };
  if (old) {
    tx.add(
      "UPDATE users SET username=?,role=?,status=?,data=?,password_hash=coalesce(?,password_hash),version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      username,
      role,
      status,
      json(info),
      password ? passwordHash(password, tx.env.ISTORE_PEPPER) : null,
      key,
    );
    tx.add("DELETE FROM sessions WHERE user_id=?", key);
  } else
    tx.add(
      "INSERT INTO users(id,username,password_hash,role,status,data,created_by) VALUES(?,?,?,?,?,?,?)",
      key,
      username,
      passwordHash(password!, tx.env.ISTORE_PEPPER),
      role,
      status,
      json(info),
      tx.actor.id,
    );
  tx.writes.push(
    audit(
      tx.db,
      tx.actor.id,
      "users",
      p.id && password ? "reset_password" : "user",
      key,
      old,
      { username, role, status, ...info },
    ),
  );
  return { id: key };
}
