import test from "node:test";
import assert from "node:assert/strict";
import { totals, paymentState } from "../shared/money.ts";
import { csv } from "../shared/csv.ts";
import { period } from "../shared/reports.ts";
test("Rupiah integer dan sisa pembulatan per unit", () => {
  const result = totals(
    [
      { cost: 10, price: 11 },
      { cost: 30, price: 44 },
      { cost: 17, price: 20 },
    ],
    7,
    2,
  );
  assert.equal(result.profit, 13);
  assert.equal(
    result.portions.reduce((s, v) => s + v, 0),
    70,
  );
  assert.throws(() => totals([{ cost: 1, price: 10 }], 11));
  assert.deepEqual(
    [0, 1, 2].map((n) => paymentState(n, 2)),
    ["Unpaid", "Partial", "Paid"],
  );
  assert.equal(new Date(period(3)[0]).getUTCDay(), 1);
});
test("CSV BOM, formula, nomor IMEI, tanda kutip dan nominal", () => {
  const data = csv([["=test", " @test", "001234567890123", 'a"b', -30]]);
  assert.equal(
    data,
    '\ufeff"\'=test","\' @test","001234567890123","a""b",-30\r\n',
  );
});
