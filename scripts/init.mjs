import { passwordHash } from "../shared/password.ts";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { methods } from "../shared/meta.ts";
const remote = process.argv.includes("--remote");
const qa = !remote && process.argv.includes("--qa");
const username = (process.env.ISTORE_ADMIN || "admin").toLowerCase();
if (!/^[\w.-]{3,48}$/.test(username)) throw Error("Username tidak valid");
const file = qa ? ".local/qa-login.json" : ".local/login.json";
if (!remote && existsSync(file))
  throw Error("Akun lokal sudah dibuat. Lihat .local/login.json");
const password =
  process.env.ISTORE_PASSWORD ||
  (!remote && randomBytes(18).toString("base64url"));
if (!password || password.length < 12 || password.length > 128)
  throw Error("Tentukan ISTORE_PASSWORD sepanjang 12–128 karakter.");
mkdirSync(".local", { recursive: true });
if (remote && !process.env.ISTORE_PEPPER)
  throw Error("ISTORE_PEPPER belum diatur");
const hash = passwordHash(
  password,
  remote ? process.env.ISTORE_PEPPER : undefined,
);
const sql = [
  `INSERT INTO users(id,username,password_hash,role,status,data) VALUES('USR-OWNER','${username}','${hash}','admin','Active','{"name":"Pemilik"}');`,
];
const localCatalog =
  !remote && existsSync(".local/catalog.mjs")
    ? (await import("../.local/catalog.mjs")).default
    : {};
const defaults = {
  conditions: ["Baru", "Bekas"],
  ...localCatalog,
  payment_methods: methods,
  bank_accounts: ["Kas tunai"],
};
for (const [table, values] of Object.entries(defaults))
  values.forEach((name, i) =>
    sql.push(
      `INSERT INTO ${table}(id,status,created_by,data) VALUES('${table}-${i}','Active','USR-OWNER','${JSON.stringify({ name, ...(table === "payment_methods" && i === 8 ? { delay: 0 } : {}), duration: table === "warranty_types" ? [0, 30, 365][i] : 0 }).replaceAll("'", "''")}');`,
    ),
  );
sql.push(
  `INSERT INTO app_settings(id,status,created_by,data) VALUES('shop','Active','USR-OWNER','{"name":"iStore","address":"","phone":"","date":"${new Date().toISOString().slice(0, 10)}"}');`,
);
writeFileSync(".local/init.sql", sql.join("\n"), { mode: 0o600 });
const run = spawnSync(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "d1",
    "execute",
    "DB",
    ...(remote
      ? ["--remote", "--config", "wrangler.production.jsonc"]
      : ["--local"]),
    "--file=.local/init.sql",
    "--yes",
    ...(qa ? ["--persist-to=.local/qa"] : []),
  ],
  { stdio: "inherit" },
);
if (run.status !== 0) throw Error("Inisialisasi gagal");
if (!remote) {
  writeFileSync(file, JSON.stringify({ username, password }), { mode: 0o600 });
  console.log(
    "Kredensial lokal tersedia di istore/" +
      file +
      ". Jangan bagikan file ini.",
  );
}
