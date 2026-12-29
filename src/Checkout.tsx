import { useState } from "react";
import {
  Plus,
  Trash2,
  Check,
  ReceiptText,
  ArrowLeftRight,
  Smartphone,
  Wallet,
  ArrowRight,
  ShoppingBag,
} from "lucide-react";
import { today, days, rupiah, shortIMEI, type Row } from "../shared/meta";
import {
  Button,
  Field,
  Choose,
  SearchBox,
  useStore,
  useRemote,
  useDebounce,
  query,
  Failure,
  Loading,
  Empty,
  asDate,
} from "./lib";
import { useSubmit } from "./useSubmit";

export function PaymentFields({
  row,
  change,
  date,
}: {
  row: Row;
  change: (r: Row) => void;
  date: string;
}) {
  const { catalog } = useStore();
  const methods = catalog.options.method.filter(
    (o: Row) => o.id !== "payment_methods-7",
  );
  return (
    <div className="formgrid full">
      <Field title="Metode pembayaran">
        <Choose
          options={methods}
          placeholder="Pilih metode"
          value={row.method}
          onChange={(method) => {
            const m = methods.find((x: Row) => x.id === method);
            change({
              method,
              delay: m.delay || 0,
              account: m.account || row.account || "bank_accounts-0",
            });
          }}
        />
      </Field>
      <Field title="Rekening tujuan">
        <Choose
          options={catalog.options.account}
          placeholder="Pilih rekening"
          value={row.account}
          onChange={(account) => change({ account })}
        />
      </Field>
      <Field title="Nominal dibayar">
        <input
          type="number"
          name="amount"
          min={1}
          required
          placeholder="Rp 0"
          value={row.amount ?? ""}
          onChange={(e) =>
            change({ amount: e.target.valueAsNumber || undefined })
          }
        />
      </Field>
      <Field title="Cair setelah (hari)">
        <input
          type="number"
          name="delay"
          min={0}
          max={365}
          value={row.delay ?? 0}
          onChange={(e) =>
            change({
              delay: Math.max(
                0,
                Math.min(365, Math.trunc(e.target.valueAsNumber || 0)),
              ),
            })
          }
        />
      </Field>
      {date && (
        <small className="full cashHint">
          Masuk ke {catalog.names[row.account] || "rekening tujuan"} pada{" "}
          {asDate(days(date, row.delay || 0))}
        </small>
      )}
    </div>
  );
}
export default function Checkout() {
  const { catalog, go, can } = useStore(),
    { busy, save, error, fail } = useSubmit();
  const { options, names } = catalog;
  const [q, search] = useState(
    () => new URLSearchParams(location.hash.split("?")[1]).get("q") || "",
  );
  const [page, pageTo] = useState(1),
    [cart, set] = useState<Row[]>([]),
    [info, update] = useState<Row>({ date: today() }),
    [trade, swap] = useState<Row | null>(null),
    [payments, pay] = useState<Row[]>([]);
  const {
    data,
    error: issue,
    retry,
  } = useRemote(
    "list/units?" +
      query({
        selectable: 1,
        page,
        size: 5,
        sort: "date",
        dir: "asc",
        q: useDebounce(q),
      }),
  );
  const subtotal = cart.reduce((a, x) => a + (x.price || 0), 0),
    total = subtotal + (info.fees || 0) - (info.discount || 0),
    value = trade?.value || 0,
    owed = Math.max(0, total - value),
    paid = payments.reduce((a, x) => a + (x.amount || 0), 0),
    balance = owed - paid,
    payout = Math.max(0, value - total);
  const patch = (x: Row) => update({ ...info, ...x }),
    modify = (i: number, r: Row) =>
      set(cart.map((x, j) => (j === i ? { ...x, ...r } : x)));
  const addPay = () =>
    pay([
      ...payments,
      {
        amount: balance,
        method: "payment_methods-0",
        account: "bank_accounts-0",
        delay: 0,
      },
    ]);
  const number = (k: string, label: string) => (
    <Field title={label}>
      <input
        name={k}
        type="number"
        min={0}
        placeholder="Rp 0"
        value={info[k] ?? ""}
        onChange={(e) => patch({ [k]: e.target.valueAsNumber || 0 })}
      />
    </Field>
  );
  function submit() {
    if (!cart.length) return fail("Pilih minimal satu barang.");
    if (trade && !trade.model) return fail("Pilih model HP tukar tambah.");
    if (total < 0 || balance < 0 || info.discount > subtotal)
      return fail("Periksa diskon dan nominal pembayaran.");
    if (!can("operations") || busy) return;
    save(
      "sell",
      {
        ...info,
        trade: trade || undefined,
        items: cart.map((x) => ({
          unit: x.id,
          price: x.price,
          version: x.version,
          end: x.warrantyOn ? x.end : undefined,
        })),
        payments,
      },
      (r) => go("outgoing", { q: r.id }),
    );
  }
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Point of Sale</h1>
          <p>Penjualan baru · Harga katalog bisa disesuaikan saat transaksi.</p>
        </div>
        <Button onClick={() => go("outgoing")}>
          <ReceiptText /> Barang Keluar
        </Button>
      </div>
      <form
        className="saleLayout"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement)
            e.preventDefault();
        }}
      >
        <div className="stack">
          <section className="panel padded stack">
            <h2 className="sectionTitle">
              <span>01</span> Detail penjualan
            </h2>
            <div className="unitGrid">
              <Field title="Tanggal terjual">
                <input
                  name="date"
                  type="date"
                  required
                  max={today()}
                  value={info.date}
                  onChange={(e) => patch({ date: e.target.value })}
                />
              </Field>
              <Field title="Nama pelanggan">
                <input
                  name="customerName"
                  required
                  placeholder="Nama pembeli"
                  maxLength={120}
                  onChange={(e) => patch({ customerName: e.target.value })}
                />
              </Field>
              <Field title="Nomor WhatsApp">
                <input
                  name="phone"
                  required
                  type="tel"
                  placeholder="08xxxxxxxxxx"
                  maxLength={24}
                  onChange={(e) => patch({ phone: e.target.value })}
                />
              </Field>
            </div>
          </section>
          <section className="panel padded stack">
            <h2 className="sectionTitle">
              <span>02</span> Barang yang dibeli
            </h2>
            <SearchBox
              value={q}
              change={(v) => {
                search(v);
                pageTo(1);
              }}
              placeholder="Cari model, ID unit atau 4 digit IMEI"
            />
            {issue ? (
              <Failure error={issue} retry={retry} />
            ) : !data ? (
              <Loading />
            ) : !data.rows.length ? (
              <Empty text="Belum ada unit siap jual yang cocok." />
            ) : (
              <div className="stockPick">
                {data.rows.map((x: Row) => {
                  const selected = cart.some((v) => v.id === x.id);
                  return (
                    <button
                      type="button"
                      className="product"
                      key={x.id}
                      disabled={selected || cart.length >= 30}
                      onClick={() =>
                        set([
                          ...cart,
                          { ...x, price: x.recommended || undefined },
                        ])
                      }
                    >
                      {x.photo ? (
                        <img className="thumb" src={"/api/photos/" + x.photo} />
                      ) : (
                        <Smartphone />
                      )}
                      <div>
                        <b>
                          {[names[x.model], names[x.capacity], names[x.color]]
                            .filter(Boolean)
                            .join(" · ")}
                        </b>
                        <small>
                          IMEI {shortIMEI(x.imei) || "—"} · ID {x.id.slice(-6)}{" "}
                          · {asDate(x.date)}
                        </small>
                      </div>
                      <b>{rupiah(x.recommended)}</b>
                      {selected ? <Check /> : <Plus />}
                    </button>
                  );
                })}
              </div>
            )}
            {data?.stats.count > 5 && (
              <div className="row">
                <Button
                  size="sm"
                  disabled={page === 1}
                  onClick={() => pageTo(page - 1)}
                >
                  Sebelumnya
                </Button>
                <small>
                  {page} / {Math.ceil(data!.stats.count / 5)}
                </small>
                <Button
                  size="sm"
                  disabled={page * 5 >= data!.stats.count}
                  onClick={() => pageTo(page + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            )}
            {cart.map((x, i) => (
              <div key={x.id} className="unitBlock stack">
                <div className="row">
                  <b>
                    {names[x.model]} · {names[x.color]} ·{" "}
                    {shortIMEI(x.imei) || x.id.slice(-6)}
                  </b>
                  <Button
                    aria-label="Hapus dari daftar"
                    size="icon"
                    variant="ghost"
                    onClick={() => set(cart.filter((v) => v.id !== x.id))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="formgrid">
                  <Field title="Harga katalog">
                    <strong className="catalogPrice">
                      {rupiah(x.recommended)}
                    </strong>
                  </Field>
                  <Field title="Harga jual">
                    <input
                      name="price"
                      required
                      type="number"
                      min={1}
                      value={x.price ?? ""}
                      onChange={(e) =>
                        modify(i, {
                          price: e.target.valueAsNumber || undefined,
                        })
                      }
                    />
                  </Field>
                  <label className="remember">
                    <input
                      type="checkbox"
                      checked={!!x.warrantyOn}
                      onChange={(e) =>
                        modify(i, { warrantyOn: e.target.checked })
                      }
                    />{" "}
                    Kasih garansi?
                  </label>
                  {x.warrantyOn && (
                    <Field title="Garansi sampai">
                      <input
                        type="date"
                        required
                        name="end"
                        min={info.date}
                        value={x.end || ""}
                        onChange={(e) => modify(i, { end: e.target.value })}
                      />
                    </Field>
                  )}
                </div>
              </div>
            ))}
          </section>
          <section className="panel padded stack">
            <div className="row">
              <h2 className="sectionTitle">
                <ArrowLeftRight /> Tukar tambah
              </h2>
              <label className="remember">
                <input
                  type="checkbox"
                  checked={!!trade}
                  onChange={(e) =>
                    swap(
                      e.target.checked ? { account: "bank_accounts-0" } : null,
                    )
                  }
                />{" "}
                Pakai HP lama
              </label>
            </div>
            {trade && (
              <div className="formgrid">
                <Field title="Model HP lama *">
                  <Choose
                    options={options.model}
                    value={trade.model}
                    onChange={(model) => swap({ ...trade, model })}
                  />
                </Field>
                <Field title="Nilai HP lama">
                  <input
                    name="value"
                    type="number"
                    min={0}
                    placeholder="Rp 0"
                    onChange={(e) =>
                      swap({ ...trade, value: e.target.valueAsNumber || 0 })
                    }
                  />
                </Field>
                <Field title="IMEI · 4 digit terakhir">
                  <input
                    maxLength={4}
                    pattern="[0-9]{4}"
                    inputMode="numeric"
                    value={trade.imei || ""}
                    onChange={(e) =>
                      swap({
                        ...trade,
                        imei: e.target.value.replace(/\D/g, "") || null,
                      })
                    }
                  />
                </Field>
                <Field title="condition">
                  <Choose
                    options={options.condition}
                    value={trade.condition}
                    onChange={(condition) => swap({ ...trade, condition })}
                  />
                </Field>
                {payout > 0 && (
                  <Field title="Dibayar toko dari">
                    <Choose
                      options={options.account}
                      value={trade.account}
                      onChange={(account) => swap({ ...trade, account })}
                    />
                  </Field>
                )}
                <strong className="full">
                  {payout > 0
                    ? "Toko membayar " + rupiah(payout)
                    : "Pelanggan menambah " + rupiah(owed)}
                </strong>
              </div>
            )}
          </section>
          <section className="panel padded stack">
            <div className="row">
              <h2 className="sectionTitle">
                <span>03</span> Pembayaran
              </h2>
              <Button
                size="sm"
                disabled={balance <= 0 || payments.length >= 20}
                onClick={addPay}
              >
                <Plus /> Pembayaran
              </Button>
            </div>
            {!payments.length && (
              <p>
                Tambahkan pembayaran penuh atau cicilan. Sisa tagihan bisa
                dilunasi dari Barang Keluar.
              </p>
            )}
            {payments.map((row, i) => (
              <div key={i} className="unitBlock stack">
                <div className="row">
                  <b>Pembayaran {i + 1}</b>
                  <Button
                    aria-label="Hapus pembayaran"
                    size="icon"
                    variant="ghost"
                    onClick={() => pay(payments.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <PaymentFields
                  row={row}
                  date={info.date}
                  change={(v) =>
                    pay(payments.map((x, j) => (i === j ? { ...x, ...v } : x)))
                  }
                />
              </div>
            ))}
          </section>
        </div>
        <section className="panel padded stack bill">
          <h2 className="sectionTitle">
            <ShoppingBag /> Ringkasan · {cart.length} unit
          </h2>
          {cart.map((x) => (
            <div className="row" key={x.id}>
              <span>
                {names[x.model]}
                <small>{shortIMEI(x.imei) || x.id.slice(-6)}</small>
              </span>
              <b>{rupiah(x.price)}</b>
            </div>
          ))}
          <div className="formgrid">
            {number("discount", "Diskon")}
            {number("fees", "Biaya")}
          </div>
          <Field title="note">
            <input
              name="note"
              placeholder="Opsional"
              onChange={(e) => patch({ note: e.target.value })}
            />
          </Field>
          <hr />
          <div className="row">
            <span>Subtotal</span>
            <b>{rupiah(subtotal)}</b>
          </div>
          <div className="row">
            <b>Total invoice</b>
            <b>{rupiah(total)}</b>
          </div>
          {trade && (
            <div className="row">
              <span>HP lama</span>
              <b>− {rupiah(value)}</b>
            </div>
          )}
          <div className="row">
            <span>Pembayaran</span>
            <b>{rupiah(paid)}</b>
          </div>
          <div className="balanceBox">
            <small>
              {payout
                ? "Toko membayar"
                : balance < 0
                  ? "Kelebihan bayar"
                  : "Sisa tagihan"}
            </small>
            <strong>{rupiah(payout || Math.abs(balance))}</strong>
          </div>
          {balance > 0 && (
            <Button onClick={addPay}>
              <Wallet /> Bayar sisa sekarang
            </Button>
          )}
          {error && <Failure error={error} />}
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !cart.length || balance < 0 || total < 0}
          >
            {busy
              ? "Menyimpan…"
              : balance
                ? "Simpan dengan sisa tagihan"
                : "Simpan penjualan"}
            <ArrowRight />
          </Button>
        </section>
      </form>
    </>
  );
}
