import { useState } from "react";
import { ShoppingBag, Plus, X, Smartphone, Check, Trash2 } from "lucide-react";
import { today, rupiah, type Row } from "../shared/meta";
import { totals } from "../shared/money";
import {
  useStore,
  Button,
  Choose,
  Field,
  Modal,
  SearchBox,
  Empty,
  Loading,
  Failure,
  query,
  useRemote,
  useDebounce,
} from "./lib";
import { useSubmit } from "./useSubmit";
export default function Checkout() {
  const { catalog, open, can, go } = useStore();
  const initial = Object.fromEntries(
    new URLSearchParams(location.hash.split("?")[1]),
  );
  const [q, search] = useState(initial.q || ""),
    [page, setPage] = useState(1),
    [customer, setCustomer] = useState(initial.customer || ""),
    [cart, setCart] = useState<Row[]>([]),
    [pay, split] = useState<Row[]>([]),
    [discount, rebate] = useState(0),
    [fees, fee] = useState(0),
    [date, setDate] = useState(today()),
    [trade, exchange] = useState<Row>(),
    [note, notes] = useState(""),
    [confirm, ask] = useState(false);
  const { busy, save, error, fail } = useSubmit();
  const {
    data,
    error: problem,
    retry,
  } = useRemote(
    "list/units?" +
      query({
        page,
        size: 10,
        selectable: customer || "-",
        q: useDebounce(q),
        sort: "date",
        dir: "asc",
      }),
  );
  const items = cart.map((u) => ({ unit: u.id, cost: u.cost, price: u.price }));
  const subtotal = items.reduce((n, i) => n + i.price, 0);
  const { total, profit } = totals(
    items.length ? items : [{ cost: 0, price: 0 }],
    Math.min(discount, subtotal),
    fees,
  );
  const paid = pay.reduce((n, i) => n + i.amount, trade?.value || 0);
  const methods = catalog.options.method.filter(
    (m: Row) => m.id !== "payment_methods-7",
  );
  function patch(i: number, d: Row) {
    split(pay.map((m, j) => (j === i ? { ...m, ...d } : m)));
  }
  function checkout() {
    save(
      "sell",
      { items, customer, note, date, trade, payments: pay, discount, fees },
      async (result) => {
        setCart([]);
        split([]);
        rebate(0);
        fee(0);
        exchange(undefined);
        notes("");
        search("");
        setCustomer("");
        setPage(1);
        ask(false);
        go("sales", { q: result.id });
      },
    );
  }
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Point of Sale</h1>
          <p>Unit paling lama masuk ditampilkan lebih dulu.</p>
        </div>
        <Button onClick={() => go("sales")}>Daftar invoice</Button>
      </div>
      <div className="pos">
        <section className="padded panel stack">
          <div className="row">
            <h2>Pilih unit</h2>
            <small>{data?.stats.count || 0} tersedia</small>
          </div>
          <SearchBox
            value={q}
            change={(s) => {
              search(s);
              setPage(1);
            }}
            placeholder="Cari model atau IMEI…"
          />
          {problem ? (
            <Failure error={problem} retry={retry} />
          ) : !data ? (
            <Loading />
          ) : !data.rows.length ? (
            <Empty />
          ) : (
            data.rows.map((u: Row) => {
              const picked = cart.some((x) => x.id === u.id);
              return (
                <button
                  className="product"
                  disabled={picked}
                  key={u.id}
                  onClick={() =>
                    setCart([...cart, { ...u, price: u.recommended }])
                  }
                >
                  {u.photo ? (
                    <img className="thumb" src={"/api/photos/" + u.photo} />
                  ) : (
                    <Smartphone />
                  )}
                  <div>
                    <strong>
                      {catalog.names[u.model]} · {catalog.names[u.capacity]}
                    </strong>
                    <small>
                      {catalog.names[u.color]} · {u.imei}
                    </small>
                    <small>
                      {catalog.names[u.location]} · {u.age} hari{" "}
                      {u.status === "Reserved" ? "· Pesanan" : ""}
                    </small>
                  </div>
                  <b>{rupiah(u.recommended)}</b>
                  {picked ? <Check /> : <Plus />}
                </button>
              );
            })
          )}
          <div className="row">
            <Button
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Sebelumnya
            </Button>
            <small>{page}</small>
            <Button
              size="sm"
              disabled={page * 10 >= (data?.stats.count || 0)}
              onClick={() => setPage(page + 1)}
            >
              Berikutnya
            </Button>
          </div>
        </section>
        <section className="padded panel stack">
          <div className="row">
            <h2>Penjualan · {cart.length} unit</h2>
            <ShoppingBag />
          </div>
          <Field title="customer">
            <div className="tools nowrap">
              <Choose
                options={catalog.options.customer}
                value={customer}
                onChange={(c) => {
                  setCustomer(c);
                  setPage(1);
                  setCart(cart.filter((x) => x.status !== "Reserved"));
                }}
              />
              {can("manage") && (
                <Button
                  size="icon"
                  aria-label="Pelanggan baru"
                  onClick={() => open("master", { kind: "customer" })}
                >
                  <Plus />
                </Button>
              )}
            </div>
          </Field>
          <Field title="date">
            <input
              value={date}
              type="date"
              max={today()}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          {!cart.length ? (
            <Empty text="Pilih iPhone untuk membuat invoice." />
          ) : (
            cart.map((u, i) => (
              <div className="stack lineitem" key={u.id}>
                <div className="row">
                  <div>
                    <b>
                      {catalog.names[u.model]} · {catalog.names[u.capacity]}
                    </b>
                    <small>
                      {u.imei} · Modal {rupiah(u.cost)}
                    </small>
                  </div>
                  <Button
                    size="icon"
                    aria-label="Hapus unit"
                    onClick={() => setCart(cart.filter((x) => x.id !== u.id))}
                  >
                    <X />
                  </Button>
                </div>
                <Field title="price">
                  <input
                    aria-label="Harga jual"
                    type="number"
                    min={1}
                    value={u.price || ""}
                    onChange={(e) =>
                      setCart(
                        cart.map((x, j) =>
                          j === i
                            ? {
                                ...x,
                                price: Math.min(
                                  1e11,
                                  Math.max(
                                    0,
                                    Math.round(Number(e.target.value)),
                                  ),
                                ),
                              }
                            : x,
                        ),
                      )
                    }
                  />
                </Field>
              </div>
            ))
          )}
          <div className="formgrid">
            {(
              [
                ["Diskon", discount, rebate],
                ["Biaya tambahan", fees, fee],
              ] as const
            ).map(([k, v, set]) => (
              <Field title={k} key={k}>
                <input
                  type="number"
                  min={0}
                  value={v || ""}
                  placeholder="0"
                  onChange={(e) =>
                    set(
                      Math.max(
                        0,
                        Math.min(1e11, Math.round(Number(e.target.value))),
                      ),
                    )
                  }
                />
              </Field>
            ))}
          </div>
          <div className="row">
            <span>Subtotal</span>
            {rupiah(subtotal)}
          </div>
          {can("finance") && (
            <div className="row">
              <span>Laba kotor</span>
              {rupiah(profit)}
            </div>
          )}
          <div className="row">
            <b>Total</b>
            <h2>{rupiah(total)}</h2>
          </div>
          <hr />
          <div className="row">
            <h3>Pembayaran</h3>
            <Button
              size="sm"
              disabled={paid >= total || pay.length >= 20}
              onClick={() =>
                split([
                  ...pay,
                  {
                    method: methods.find((m: Row) => m.status === "Active")?.id,
                    amount: total - paid,
                  },
                ])
              }
            >
              <Plus />
              Metode
            </Button>
          </div>
          {!pay.length && (
            <small>
              Tanpa pembayaran, invoice tercatat belum dibayar. Tambahkan
              beberapa metode untuk membagi pembayaran.
            </small>
          )}
          {pay.map((v, i) => (
            <div className="payment" key={i}>
              <Choose
                options={methods}
                value={v.method}
                onChange={(method) => patch(i, { method })}
              />
              <input
                type="number"
                min={1}
                aria-label="Nominal"
                value={v.amount || ""}
                onChange={(e) => patch(i, { amount: Number(e.target.value) })}
              />
              <Button
                size="icon"
                aria-label="Hapus metode"
                onClick={() => split(pay.filter((_, j) => i !== j))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <label className="remember">
            <input
              type="checkbox"
              checked={!!trade}
              onChange={(e) => exchange(e.target.checked ? {} : undefined)}
            />{" "}
            Tukar tambah
          </label>
          {trade && (
            <div className="formgrid">
              {["model", "condition"].map((k) => (
                <Field title={k} key={k}>
                  <Choose
                    options={catalog.options[k]}
                    value={trade[k]}
                    onChange={(v) => exchange({ ...trade, [k]: v })}
                  />
                </Field>
              ))}
              <Field title="IMEI lama">
                <input
                  value={trade.imei || ""}
                  onChange={(e) => exchange({ ...trade, imei: e.target.value })}
                />
              </Field>
              <Field title="value">
                <input
                  type="number"
                  value={trade.value || ""}
                  onChange={(e) =>
                    exchange({ ...trade, value: Number(e.target.value) })
                  }
                />
              </Field>
            </div>
          )}
          <Field title="note">
            <input value={note} onChange={(e) => notes(e.target.value)} />
          </Field>
          <div className="row">
            <b>Sisa pembayaran</b>
            <b>{rupiah(total - paid)}</b>
          </div>
          {(discount > subtotal || paid > total) && (
            <Failure error="Periksa diskon dan pembayaran." />
          )}
          <Button
            variant="primary"
            disabled={
              !cart.length ||
              !customer ||
              discount > subtotal ||
              paid > total ||
              busy ||
              cart.some((x) => x.price <= 0)
            }
            onClick={() => {
              fail("");
              ask(true);
            }}
          >
            Tinjau penjualan
          </Button>
        </section>
      </div>
      {confirm && (
        <Modal
          title="Konfirmasi penjualan"
          onClose={() => {
            if (!busy) ask(false);
          }}
        >
          <div className="padded stack">
            <p>
              {catalog.names[customer]} · {cart.length} unit · {date}
            </p>
            {cart.map((u) => (
              <div className="row" key={u.id}>
                {u.imei}
                <b>{rupiah(u.price)}</b>
              </div>
            ))}
            <hr />
            <div className="row">
              Total <b>{rupiah(total)}</b>
            </div>
            <div className="row">
              Pembayaran <b>{rupiah(paid)}</b>
            </div>
            <div className="row">
              Sisa <b>{rupiah(total - paid)}</b>
            </div>
            {error && <Failure error={error} />}
            <div className="end">
              <Button disabled={busy} onClick={() => ask(false)}>
                Kembali
              </Button>
              <Button disabled={busy} variant="primary" onClick={checkout}>
                {busy ? "Memproses…" : "Terbitkan invoice"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
