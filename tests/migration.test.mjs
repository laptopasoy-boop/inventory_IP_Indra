import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

test("Migrasi retail mempertahankan unit lama dan relasi pergerakan", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const apply = (file) => db.exec(readFileSync("migrations/" + file, "utf8"));
  for (const file of ["0001_store.sql", "0002_trade.sql", "0003_integrity.sql"])
    apply(file);
  db.exec(`
    INSERT INTO users(id, username, password_hash, role, status, data)
    VALUES ('u', 'owner', 'unused', 'admin', 'Active', '{}');
    INSERT INTO inventory_units(id, status, created_by, data)
    VALUES ('unit', 'Available', 'u', '{"date":"2025-03-19","imei":"012345678901234","cost":5000000}');
    INSERT INTO inventory_movements(id, status, created_by, data)
    VALUES ('movement', 'Available', 'u', '{"date":"2025-03-19","unit":"unit"}');
    BEGIN;
  `);
  apply("0004_retail.sql");
  db.exec("COMMIT");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  const row = db
    .prepare(
      "SELECT u.imei,u.cost FROM inventory_units u JOIN inventory_movements m ON m.unit_id=u.id WHERE m.id='movement'",
    )
    .get();
  assert.equal(row.imei, "012345678901234");
  assert.equal(row.cost, 5000000);
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM bank_accounts").get().n,
    1,
  );
});
