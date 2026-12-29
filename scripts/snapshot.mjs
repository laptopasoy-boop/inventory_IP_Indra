import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
const source = resolve(".wrangler/state/v3");
const root = resolve(".local/backups");
const id = process.argv[3] || new Date().toISOString().replace(/\D/g, "");
if (!/^\d{17}$/.test(id))
  throw Error("Gunakan nomor snapshot dari perintah backup.");
const backup = resolve(root, id);
function manifest(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => {
      const full = resolve(file.parentPath, file.name);
      return [
        full.slice(dir.length),
        createHash("sha256").update(readFileSync(full)).digest("hex"),
      ];
    })
    .sort();
}
if (process.argv[2] === "backup") {
  if (!existsSync(source) || existsSync(backup))
    throw Error("State lokal tidak ada atau snapshot sudah ada.");
  mkdirSync(root, { recursive: true });
  cpSync(source, backup, { recursive: true, force: false, errorOnExist: true });
  const files = JSON.stringify(manifest(source));
  if (files !== JSON.stringify(manifest(backup)))
    throw Error("State berubah. Matikan server dan ulangi.");
  writeFileSync(backup + ".json", files);
  console.log("Snapshot lokal D1 dan R2 tersimpan di", backup);
} else if (process.argv[2] === "restore") {
  const dest = resolve(".local", "restore-" + id);
  if (existsSync(dest)) throw Error("Tujuan pemulihan sudah ada.");
  if (
    JSON.stringify(manifest(backup)) !== readFileSync(backup + ".json", "utf8")
  )
    throw Error("Isi snapshot berubah.");
  // --persist-to uses a v3 subdirectory.
  cpSync(backup, resolve(dest, "v3"), {
    recursive: true,
    errorOnExist: true,
    force: false,
  });
  console.log(
    "Salinan terpisah siap diuji. Jalankan npx wrangler dev --local --port 8792 --persist-to=.local/restore-" +
      id,
  );
} else throw Error("Gunakan backup atau restore.");
