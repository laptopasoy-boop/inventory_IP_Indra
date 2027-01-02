import { useState, useEffect, useRef } from "react";
import {
  Plus,
  Trash2,
  Check,
  Undo2,
  ArrowLeftRight,
  Smartphone,
  Wallet,
  ArrowRight,
  ShoppingBag,
} from "lucide-react";
import { today, days, rupiah, shortIMEI, type Row } from "../shared/meta";
import {
  Button,
  Modal,
  MoneyInput,
  readDraft,
  useDraft,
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
          placeholder="— Pilih —"
          value={row.method}
          onChange={(method) => {
            const m = methods.find((x: Row) => x.id === method);
            change({
              method,
              delay: 0,
              account: m.account || row.account || "bank_accounts-0",
            });
          }}
        />
      </Field>
      <Field title="Rekening tujuan">
        <Choose
          options={catalog.options.account}
          placeholder="— Pilih —"
          value={row.account}
          onChange={(account) => change({ account })}
        />
      </Field>
      <Field title="Nominal dibayar">
        <MoneyInput
          name="amount"
          required
          value={row.amount}
          change={(amount) => change({ amount })}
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
          {(row.delay || 0) === 0
            ? "Dana langsung masuk ke " +
              (catalog.names[row.account] || "rekening tujuan") +
              " hari ini (" +
              asDate(date) +
              ")"
            : "Masuk ke " +
              (catalog.names[row.account] || "rekening tujuan") +
              " pada " +
              asDate(days(date, row.delay || 0))}
        </small>
      )}
    </div>
  );
}
export default function Checkout({ initial }: { initial: Row }) {
  const { catalog, go, can, close } = useStore(),
    { busy, save, error, fail } = useSubmit();
  const { options, names } = catalog;
  const key = "pos:" + catalog.user.id;
  const [stored] = useState(() => readDraft(key) || {}),
    [step, stepTo] = useState(0),
    [removed, undo] = useState<Row>(),
    [q, search] = useState<string>(initial.q || ""),
    [page, pageTo] = useState(1),
    [cart, set] = useState<Row[]>(stored.cart || []),
    [info, update] = useState<Row>(stored.info || { date: today() }),
    [trade, swap] = useState<Row | null>(stored.trade || null),
    [payments, pay] = useState<Row[]>(stored.payments || []);
  const draft = useDraft(
    key,
    { cart, info, trade, payments },
    !!(
      cart.length ||
      info.customerName ||
      info.phone ||
      trade ||
      payments.length ||
      info.note ||
      info.date !== today() ||
      info.fees ||
      info.discount ||
      info.due
    ),
    true,
  );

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
  const requested = useRef(initial.q);
  useEffect(() => {
    if (!requested.current || !data) return;
    const item = data.rows.find((r: Row) => r.id === requested.current);
    requested.current = "";
    if (item)
      set((prev) =>
        prev.length >= 30 || prev.some((x) => x.id === item.id)
          ? prev
          : [...prev, { ...item, price: item.recommended || undefined }],
      );
  }, [data]);
  function remove(x: Row) {
    undo(x);
    set(cart.filter((v) => v.id !== x.id));
    if (cart.length === 1) stepTo(0);
  }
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
      <MoneyInput name={k} value={info[k]} change={(v) => patch({ [k]: v })} />
    </Field>
  );
  function submit() {
    if (!cart.length) return fail("Pilih minimal satu barang.");
    if (step > 0 && cart.some((x) => !x.price))
      return fail("Masukkan harga jual tiap unit.");
    if (step > 0 && trade && !trade.model)
      return fail("Pilih model HP tukar tambah.");
    if (
      step > 0 &&
      (total < 0 || (step === 2 && balance < 0) || info.discount > subtotal)
    )
      return fail("Periksa diskon dan nominal pembayaran.");
    if (step < 2) {
      fail("");
      stepTo(step + 1);
      return;
    }
    if (payments.some((p) => !p.amount))
      return fail("Periksa nominal pembayaran.");
    if (!can("operations") || busy) return;
    if (
      balance > 0 &&
      !paid &&
      !confirm(
        "Belum ada pembayaran. Simpan dengan tagihan " + rupiah(balance) + "?",
      )
    )
      return;
    save(
      "sell",
      {
        ...info,
        due: balance ? info.due || undefined : undefined,
        trade: trade || undefined,
        items: cart.map((x) => ({
          unit: x.id,
          price: x.price,
          version: x.version,
          end: x.warrantyOn ? x.end : undefined,
        })),
        payments,
      },
      (r) => {
        sessionStorage.removeItem(key);
        go("outgoing", { q: r.id });
      },
    );
  }

  return (
    <Modal
      title="Penjualan baru"
      wide
      className="checkout"
      onClose={() => !busy && close()}
    >
      <div className="steps">
        {["Pembeli & unit", "Harga & garansi", "Pembayaran"].map((label, i) => (
          <button
            type="button"
            key={label}
            aria-current={i === step ? "step" : undefined}
            disabled={busy || i >= step}
            onClick={() => {
              stepTo(i);
              fail("");
            }}
          >
            <span>{i < step ? <Check /> : i + 1}</span>
            {label}
          </button>
        ))}
      </div>
      <form
        className="editor"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement)
            e.preventDefault();
        }}
      >
        <div className="dialogScroll padded stack" key={step}>
          {step === 0 && (
            <>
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
                    value={info.customerName || ""}
                    pattern=".*\S.*"
                    required
                    placeholder="Nama pembeli"
                    maxLength={120}
                    onChange={(e) => patch({ customerName: e.target.value })}
                  />
                </Field>
                <Field title="Nomor WhatsApp">
                  <input
                    name="phone"
                    value={info.phone || ""}
                    pattern="[+]?[0-9]{8,15}"
                    title="Gunakan 8 sampai 15 digit"
                    required
                    type="tel"
                    placeholder="08xxxxxxxxxx"
                    maxLength={24}
                    onChange={(e) =>
                      patch({
                        phone: e.target.value
                          .replace(/[^0-9+]/g, "")
                          .replace(/(?!^)\+/g, "")
                          .slice(0, 16),
                      })
                    }
                  />
                </Field>
              </div>

              <div className="row">
                <h3>Pilih unit siap jual</h3>
                <small>{cart.length} dipilih</small>
              </div>
              {cart.length > 0 && (
                <div className="cartChips">
                  {cart.map((x) => (
                    <button
                      type="button"
                      key={x.id}
                      title="Hapus dari daftar"
                      onClick={() => remove(x)}
                    >
                      {names[x.model]} · {shortIMEI(x.imei) || x.id.slice(-6)} ×
                    </button>
                  ))}
                </div>
              )}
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
                        aria-pressed={selected}
                        disabled={!selected && cart.length >= 30}
                        onClick={() =>
                          selected
                            ? remove(x)
                            : set([
                                ...cart,
                                { ...x, price: x.recommended || undefined },
                              ])
                        }
                      >
                        {x.photo ? (
                          <img
                            className="thumb"
                            src={"/api/photos/" + x.photo}
                          />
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
                            IMEI {shortIMEI(x.imei) || "—"} · ID{" "}
                            {x.id.slice(-6)} · {asDate(x.date)}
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
            </>
          )}
          {step === 1 && (
            <>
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
                      onClick={() => remove(x)}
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
                      <MoneyInput
                        name="price"
                        required
                        value={x.price}
                        change={(price) => modify(i, { price })}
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

              <div className="formgrid">
                {number("discount", "Diskon")}
                {number("fees", "Biaya")}
              </div>
              <Field title="note">
                <input
                  name="note"
                  value={info.note || ""}
                  placeholder="Opsional"
                  onChange={(e) => patch({ note: e.target.value })}
                />
              </Field>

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
                          e.target.checked
                            ? { account: "bank_accounts-0" }
                            : null,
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
                      <MoneyInput
                        name="value"
                        value={trade.value}
                        change={(value) => swap({ ...trade, value })}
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
              {can("finance") && cart.every((x) => x.cost != null) && (
                <small>
                  Estimasi laba kotor{" "}
                  {rupiah(total - cart.reduce((n, x) => n + x.cost, 0))}
                </small>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <details className="summaryItems">
                <summary>
                  <ShoppingBag /> {info.customerName} · {cart.length} unit ·{" "}
                  {rupiah(total)}
                </summary>
                {cart.map((x) => (
                  <div className="row" key={x.id}>
                    <span>
                      {names[x.model]}
                      <small>{shortIMEI(x.imei) || x.id.slice(-6)}</small>
                    </span>
                    <b>{rupiah(x.price)}</b>
                  </div>
                ))}

                <div className="row">
                  Diskon {rupiah(info.discount || 0)} · Biaya{" "}
                  {rupiah(info.fees || 0)}
                </div>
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
              </details>
              <div className="row">
                <h2 className="sectionTitle">
                  <Wallet /> Pembayaran
                </h2>
                <Button
                  size="sm"
                  disabled={balance <= 0 || payments.length >= 20}
                  onClick={addPay}
                >
                  <Plus /> Pembayaran
                </Button>
              </div>
              {!payments.length && owed > 0 && (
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
                      pay(
                        payments.map((x, j) => (i === j ? { ...x, ...v } : x)),
                      )
                    }
                  />
                </div>
              ))}

              {balance > 0 && (
                <Field title="Jatuh tempo cicilan (opsional)">
                  <input
                    type="date"
                    name="due"
                    value={info.due || ""}
                    min={info.date}
                    onChange={(e) => patch({ due: e.target.value })}
                  />
                </Field>
              )}
            </>
          )}
          {removed && step !== 2 && !cart.some((x) => x.id === removed.id) && (
            <Button
              disabled={cart.length >= 30}
              onClick={() => {
                set([...cart, removed]);
                undo(undefined);
              }}
            >
              <Undo2 /> Pulihkan {names[removed.model]}
            </Button>
          )}
          <div className="row draftInfo">
            <small>{draft || "Draf otomatis setelah mulai mengisi"}</small>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                if (confirm("Buang draf penjualan ini?")) {
                  sessionStorage.removeItem(key);
                  close();
                }
              }}
            >
              Buang draf
            </Button>
          </div>
        </div>
        <div className="dialogFoot">
          {error && <Failure error={error} />}
          <div className="row saleActions">
            <div aria-live="polite">
              <small>
                {step !== 2
                  ? cart.length + " unit · Total"
                  : payout
                    ? "Toko membayar"
                    : balance < 0
                      ? "Kelebihan bayar"
                      : balance
                        ? "Sisa tagihan"
                        : "Lunas"}
              </small>
              <strong>
                {rupiah(
                  step === 2 ? payout || Math.abs(balance) || total : total,
                )}
              </strong>
            </div>
            {step > 0 && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => {
                  stepTo(step - 1);
                  fail("");
                }}
              >
                Kembali
              </Button>
            )}
            <Button
              type="submit"
              disabled={busy || !cart.length || (step === 2 && balance < 0)}
              variant="primary"
            >
              {busy
                ? "Menyimpan…"
                : step < 2
                  ? "Lanjut"
                  : balance
                    ? paid
                      ? "Simpan cicilan"
                      : "Simpan belum bayar"
                    : "Simpan penjualan"}
              <ArrowRight />
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
