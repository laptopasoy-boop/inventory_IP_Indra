import { PaymentFields } from "./Checkout";
import { useState } from "react";
import { today, rupiah, permits, shortIMEI, type Row } from "../shared/meta";
import { actions } from "../shared/reports";
import {
  Button,
  Choose,
  Failure,
  Field,
  Modal,
  MoneyInput,
  readDraft,
  useDraft,
  Photo,
  useStore,
  useRemote,
  useDebounce,
  query,
  SearchBox,
  Loading,
  Empty,
  format,
} from "./lib";
import { useSubmit } from "./useSubmit";
import Detail from "./Detail";
import { Repeater, UnitFields } from "./UnitFields";
import { Check, Plus } from "lucide-react";
function Lookup({
  kind = "units",
  filters = {},
  choose,
  selected = [],
}: {
  kind?: string;
  filters?: Row;
  choose: (row: Row) => void;
  selected?: string[];
}) {
  const { catalog } = useStore(),
    [q, search] = useState(""),
    [page, setPage] = useState(1);
  const { data, error, retry } = useRemote(
    "list/" +
      kind +
      "?" +
      query({ ...filters, q: useDebounce(q), page, size: 6 }),
  );
  return (
    <div className="stack">
      <SearchBox
        value={q}
        change={(v) => {
          search(v);
          setPage(1);
        }}
        placeholder={
          kind === "units"
            ? "Cari model atau IMEI"
            : "Cari invoice, pelanggan, IMEI"
        }
      />
      {error ? (
        <Failure error={error} retry={retry} />
      ) : !data ? (
        <Loading />
      ) : !data.rows.length ? (
        <Empty />
      ) : (
        data.rows.map((r: Row) => (
          <button
            type="button"
            className="row linkrow"
            key={r.id}
            onClick={() => choose(r)}
          >
            <div>
              <b>{catalog.names[r.model] || r.customerName}</b>
              <small>
                {shortIMEI(r.imei)} · {r.id} ·{" "}
                {catalog.names[r.location] ||
                  format(catalog, "status", r.status)}
              </small>
            </div>
            {selected.includes(r.id) ? <Check /> : <Plus />}
          </button>
        ))
      )}
      <div className="row">
        <Button
          size="sm"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          Sebelumnya
        </Button>
        <Button
          size="sm"
          disabled={page * 6 >= (data?.stats.count || 0)}
          onClick={() => setPage(page + 1)}
        >
          Berikutnya
        </Button>
      </div>
    </div>
  );
}
function Count({ d, patch }: { d: Row; patch: (x: Row) => void }) {
  const { catalog } = useStore(),
    [q, search] = useState(""),
    [page, set] = useState(1),
    [error, fail] = useState("");
  const {
    data,
    error: problem,
    retry,
  } = useRemote(
    !d.snapshot && d.location
      ? "list/units?" +
          query({ location: d.location, stock: 1, page, size: 50, sort: "id" })
      : "",
  );
  const rows: Row[] =
    d.snapshot?.slice((page - 1) * 50, page * 50) || data?.rows || [];
  const total = d.snapshot?.length ?? data?.stats.count ?? 0;
  function scan(value: string) {
    const matches = rows.filter(
      (x) =>
        x.id === value ||
        x.imei === value ||
        x.imei2 === value ||
        shortIMEI(x.imei) === value,
    );
    if (matches.length > 1) {
      fail("Ada beberapa unit. Pilih ID yang sesuai.");
      return;
    }
    if (!matches.length && !/^\d{4}$/.test(value)) {
      fail("Pilih ID unit atau 4 digit IMEI.");
      return;
    }
    patch({ scans: [...new Set([...d.scans, matches[0]?.id || value])] });
    search("");
    fail("");
  }
  return (
    <section className="stack">
      <Field title="location">
        <Choose
          disabled={!!d.id}
          value={d.location}
          options={catalog.options.location}
          onChange={(location) => {
            patch({ location, scans: [], checked: [] });
            set(1);
          }}
        />
      </Field>
      {d.location && (
        <>
          <div
            className="tools"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                scan(q);
              }
            }}
          >
            <SearchBox
              value={q}
              change={search}
              placeholder="Masukkan IMEI, lalu tekan Enter"
            />
            <Button onClick={() => scan(q)}>Catat</Button>
          </div>
          {error && <Failure error={error} />}
          {problem && <Failure error={problem} retry={retry} />}
          <p>
            Sistem {total} · Dipindai {d.scans.length} · Selisih{" "}
            {d.scans.length - total}
          </p>
          <div className="tools">
            {d.scans.map((x: string) => (
              <Button
                size="sm"
                key={x}
                onClick={() =>
                  patch({ scans: d.scans.filter((v: string) => v !== x) })
                }
              >
                {x} ×
              </Button>
            ))}
          </div>
          <div className="countRows">
            {rows
              .filter(
                (x) =>
                  !q ||
                  x.id.includes(q) ||
                  x.imei?.includes(q) ||
                  x.imei2?.includes(q),
              )
              .map((x) => {
                const found =
                  d.scans.includes(x.id) ||
                  d.scans.includes(x.imei) ||
                  d.scans.includes(x.imei2);
                return (
                  <div className="row" key={x.id}>
                    <div>
                      {catalog.names[x.model]}
                      <small>
                        {shortIMEI(x.imei)} · {x.id}
                      </small>
                    </div>
                    <div className="tools">
                      <Button
                        size="sm"
                        variant={found ? "primary" : "outline"}
                        onClick={() => scan(x.id)}
                      >
                        Ada
                      </Button>
                      <Button
                        size="sm"
                        variant={
                          !found && d.checked.includes(x.id)
                            ? "danger"
                            : "outline"
                        }
                        onClick={() =>
                          patch({
                            checked: [...new Set([...d.checked, x.id])],
                            scans: d.scans.filter(
                              (i: string) =>
                                i !== x.id && i !== x.imei && i !== x.imei2,
                            ),
                          })
                        }
                      >
                        Kurang
                      </Button>
                    </div>
                  </div>
                );
              })}
          </div>
          {total > 50 && (
            <div className="row">
              <Button disabled={page === 1} onClick={() => set(page - 1)}>
                Sebelumnya
              </Button>
              <Button
                disabled={page * 50 >= total}
                onClick={() => set(page + 1)}
              >
                Berikutnya
              </Button>
            </div>
          )}
          <small>
            Finalisasi menandai unit yang belum diperiksa sebagai kurang. Stok
            hanya berubah setelah koreksi disetujui.
          </small>
        </>
      )}
    </section>
  );
}
const titles: Record<string, string> = {
  ...actions,
  receive: "Barang masuk (Stok baru)",
  pickReturn: "Pilih transaksi untuk pengembalian",
  user: "Akun pengguna",
  master: "Daftar pilihan",
  count: "Cek fisik stok",
  deleteCount: "Hapus sesi cek fisik stok",
  purgeRecord: "Hapus permanen data dibatalkan",
  return: "Pengembalian barang (Retur)",
  adjust: "Ajukan ubah status unit",
  transfer: "Pindah gudang / cabang",
  editSale: "Edit transaksi penjualan",
  editReceipt: "Edit barang masuk",
};
export default function Editor({
  action: a,
  row: r,
}: {
  action: string;
  row: Row;
}) {
  const { catalog, close, open } = useStore();
  const draftKey = "receive:" + catalog.user.id;
  const [d, set] = useState<Row>(() => {
    const saved = a === "receive" && readDraft(draftKey);
    if (saved) return saved;
    const data: Row = {
      ...r,
      date: ["count", "editPayment", "editUnit", "editSale", "editReceipt"].includes(a)
        ? (r.date ?? today())
        : a === "receive"
          ? ""
          : today(),
      active: r.status !== "Inactive",
      items: r.items ? r.items.map((x: Row) => ({ ...x })) : [{}],
      discount: r.discount ?? 0,
      fees: r.fees ?? 0,
      role: r.role || "staff",
      scans: r.scans || [],
      checked: r.checked || [],
      units: r.units || [],
      until: today(),
      override: r.override || ["operations"],
    };
    if (
      [
        "payment",
        "void",
        "return",
        "acceptReturn",
        "cancelIn",
        "claim",
        "deleteUnit",
        "deleteCount",
        "purgeRecord",
      ].includes(a)
    )
      data.note = "";
    if (a === "acceptReturn") {
      data.cost = r.refund > 0 ? r.refund : r.cost;
    }
    if (a === "return") {
      data.doRefund = false;
      data.refund = 0;
    }
    if (a === "payment")
      Object.assign(data, {
        amount: r.balance,
        method: "payment_methods-0",
        account: "bank_accounts-0",
        delay: 0,
      });
    if (a === "editUnit")
      data.stage = ["Transit", "Maintenance", "Available"].includes(r.status)
        ? r.status
        : "Maintenance";
    if (a === "editWarranty") data.active = true;
    if (["supplierReturn", "return"].includes(a))
      Object.assign(data, { account: "bank_accounts-0", note: "" });
    if (a === "master" && r.kind === "method") data.delay ??= 0;
    if (a === "acceptTrade") {
      data.cost = r.value;
      data.stage = "Available";
      data.note = "";
    }
    if (a === "transfer") data.units = r.units || [];
    return data;
  });
  const [uploads, upload] = useState(0),
    { save, error, fail, busy } = useSubmit();
  const draft = useDraft(draftKey, d, a === "receive");
  if (a === "detail") return <Detail kind={r.kind} record={r.record} />;
  const patch = (v: Row) => set((prev) => ({ ...prev, ...v })),
    pending = (n: number) => upload((v) => v + n);
  function input(
    k: string,
    type = "text",
    required = true,
    title = k,
    full = false,
  ) {
    if (["refund", "opening"].includes(k))
      return (
        <Field title={title} full={full}>
          <MoneyInput
            name={k}
            required={required}
            value={d[k]}
            change={(v) => patch({ [k]: v })}
          />
        </Field>
      );
    return (
      <Field title={title} full={full}>
        <input
          name={k}
          type={type}
          required={required}
          max={k === "date" ? today() : undefined}
          min={type === "number" ? 0 : k === "until" ? today() : undefined}
          minLength={type === "password" ? 12 : undefined}
          autoComplete={type === "password" ? "new-password" : "off"}
          value={d[k] ?? ""}
          onChange={(e) =>
            patch({
              [k]:
                type === "number" || type === "password"
                  ? e.target.value === ""
                    ? undefined
                    : type === "number"
                      ? e.target.valueAsNumber
                      : e.target.value
                  : e.target.value,
            })
          }
        />
      </Field>
    );
  }
  function select(k: string, opts = catalog.options[k], title = k) {
    return (
      <Field title={title}>
        <Choose
          options={opts}
          value={d[k]}
          onChange={(v) => patch({ [k]: v })}
        />
      </Field>
    );
  }
  const date = input("date", "date"),
    note = input("note", "text", false, "note", true),
    reason = input("note", "text", true, "Alasan / hasil pemeriksaan", true);
  const active = (
    <label className="remember">
      <input
        type="checkbox"
        checked={d.active}
        onChange={(e) => patch({ active: e.target.checked })}
      />
      Aktif
    </label>
  );
  const danger =
    [
      "void",
      "cancelIn",
      "deleteUnit",
      "deleteCount",
      "purgeRecord",
      "cancelReturn",
      "cancelPayment",
      "cancelClaim",
    ].includes(a) ||
    (a === "approve" && !d.accept);
  const multi = a === "transfer";
  let body;
  switch (a) {
    case "master":
    case "settings":
      body = (
        <>
          {input("name")}
          {(d.kind === "supplier" || a === "settings") && (
            <>
              {input("phone", "tel", false)}
              {input("address", "text", false, "address", true)}
            </>
          )}
          {a === "settings" && (
            <>
              <Field title="Logo toko (tampil di sidebar & PDF)" full>
                <div className="logoUploadRow">
                  {d.logo ? (
                    <img
                      src={d.logo}
                      alt="Logo toko"
                      className="logoPreview"
                    />
                  ) : (
                    <div className="logoPreview emptyLogo">Belum ada</div>
                  )}
                  <div className="tools">
                    <label className="logoPickBtn">
                      Upload logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const img = new Image();
                            img.onload = () => {
                              const size = 256;
                              const canvas = document.createElement("canvas");
                              canvas.width = size;
                              canvas.height = size;
                              const ctx = canvas.getContext("2d");
                              if (!ctx) return;
                              const scale = Math.min(
                                size / img.width,
                                size / img.height,
                              );
                              const w = img.width * scale;
                              const h = img.height * scale;
                              ctx.clearRect(0, 0, size, size);
                              ctx.drawImage(
                                img,
                                (size - w) / 2,
                                (size - h) / 2,
                                w,
                                h,
                              );
                              patch({ logo: canvas.toDataURL("image/png") });
                            };
                            img.src = String(reader.result || "");
                          };
                          reader.readAsDataURL(f);
                        }}
                      />
                    </label>
                    {d.logo && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => patch({ logo: "" })}
                      >
                        Hapus logo
                      </Button>
                    )}
                  </div>
                </div>
              </Field>
              <Field title="Target omzet bulanan">
                <MoneyInput
                  name="monthlyTarget"
                  value={d.monthlyTarget}
                  change={(monthlyTarget) => patch({ monthlyTarget })}
                />
              </Field>
            </>
          )}
          {d.kind === "account" &&
            input("opening", "number", false, "Saldo awal (Rp)")}
          {d.kind === "method" && (
            <>
              {input("delay", "number", false, "Cair setelah (hari)")}
              {select("account", catalog.options.account, "Rekening default")}
            </>
          )}
          {note}
          {a === "master" && active}
        </>
      );
      break;
    case "user":
      body = (
        <>
          {input("name")}
          {input("username")}
          {input(
            "password",
            "password",
            !r.id,
            r.id
              ? "Kata sandi baru (opsional)"
              : "Kata sandi · minimal 12 karakter",
          )}
          {select("role", [
            { id: "staff", name: "Karyawan (Stok & Penjualan)" },
            { id: "admin", name: "Master (Pemilik · Akses Penuh)" },
          ])}
          {active}
          {d.role === "staff" && (
            <div className="full stack">
              <h3>Hak akses karyawan</h3>
              <small>
                Karyawan fokus ke stok unit, jual beli, retur, dan garansi tanpa
                melihat total omzet atau laporan keuangan.
              </small>
              {permits.map((p, i) => (
                <label className="remember" key={p}>
                  <input
                    type="checkbox"
                    checked={d.override.includes(p)}
                    onChange={(e) =>
                      patch({
                        override: e.target.checked
                          ? [...d.override, p]
                          : d.override.filter((x: string) => x !== p),
                      })
                    }
                  />
                  {
                    [
                      "Operasional (Stok, Jual Beli, Retur & Garansi)",
                      "Unduh Laporan Stok",
                      "Akses Keuangan & Laba (Khusus Master)",
                    ][i]
                  }
                </label>
              ))}
            </div>
          )}
        </>
      );
      break;
    case "receive":
      body = (
        <>
          {input("date", "date", false, "Tanggal masuk barang")}
          {select("supplier")}
          <div className="full">
            <Repeater
              items={d.items}
              change={(items) => patch({ items })}
              busy={pending}
              dated={!!d.date}
            />
          </div>
          {note}
        </>
      );
      break;
    case "editUnit":
    case "acceptTrade":
      body = (
        <>
          {a === "editUnit" ? (
            input("date", "date", false, "Tanggal masuk barang")
          ) : (
            <strong>Inspeksi HP lama</strong>
          )}
          {select("supplier")}
          <div className="full">
            <UnitFields
              d={d}
              onChange={set}
              busy={pending}
              locked={
                a === "editUnit"
                  ? r.trade
                    ? ["cost"]
                    : []
                  : ["model", "cost", ...(r.imei ? ["imei"] : [])]
              }
            />
            {note}
          </div>
        </>
      );
      break;
    case "count":
      body = (
        <>
          {date}
          {note}
          <div className="full">
            <Count d={d} patch={patch} />
          </div>
        </>
      );
      break;

    case "transfer":
    case "adjust":
      body = (
        <>
          <div className="full stack">
            <strong>
              {multi
                ? d.units.length + " unit dipilih"
                : d.unit || "Pilih unit"}
            </strong>
            <Lookup
              filters={{ stock: 1 }}
              selected={multi ? d.units : [d.unit]}
              choose={(u) =>
                patch(
                  multi
                    ? {
                        units: d.units.includes(u.id)
                          ? d.units.filter((id: string) => id !== u.id)
                          : [...d.units, u.id],
                      }
                    : { unit: u.id },
                )
              }
            />
          </div>
          {a === "transfer" ? (
            <>
              {date}
              {select("destination", catalog.options.location)}
              {note}
            </>
          ) : (
            <>
              {select(
                "target",
                ["Available", "Maintenance", "Damaged", "Under Inspection"],
                "Status tujuan",
              )}
              {select("reason")}
              <Field title="Bukti foto" full>
                <Photo
                  value={d.photo}
                  busy={pending}
                  change={(photo) => patch({ photo })}
                />
              </Field>
              {reason}
            </>
          )}
        </>
      );
      break;
    case "supplierReturn":
      body = (
        <>
          <div className="full stack">
            <strong>{d.selected || "Pilih unit untuk dikembalikan"}</strong>
            <Lookup
              filters={{ returnable: 1 }}
              selected={[d.unit]}
              choose={(u) =>
                patch({
                  unit: u.id,
                  unitVersion: u.version,
                  selected: catalog.names[u.model] + " · " + u.id,
                  supplier: u.supplier,
                  refund: u.cost,
                })
              }
            />
          </div>
          {input("date", "date", true, "Tanggal retur")}
          {select("supplier")}
          {input("refund", "number", true, "Dana kembali")}
          {select("account", catalog.options.account, "Rekening penerima")}
          {reason}
        </>
      );
      break;
    case "editSale": {
      const canEditMoney = !r.returned && r.status !== "Refunded";
      const items: Row[] = Array.isArray(d.items) ? d.items : [];
      const subtotal = items.reduce(
        (sum: number, it: Row) => sum + (Number(it.price) || 0),
        0,
      );
      const discount = Number(d.discount) || 0;
      const fees = Number(d.fees) || 0;
      const total = canEditMoney
        ? Math.max(0, subtotal - discount + fees)
        : r.total;
      const balance = Math.max(0, total - (r.paid || 0));
      body = (
        <>
          {input("customerName")}
          {input("phone", "tel")}
          {input("date", "date", true, "Tanggal transaksi")}
          {balance > 0 && (
            <Field title="Jatuh tempo cicilan">
              <input
                type="date"
                name="due"
                min={d.date || r.date}
                value={d.due || ""}
                onChange={(e) => patch({ due: e.target.value || null })}
              />
            </Field>
          )}
          {canEditMoney && (
            <>
              <Field title="Diskon (Rp)">
                <MoneyInput
                  name="discount"
                  value={d.discount}
                  change={(v) => patch({ discount: v || 0 })}
                />
              </Field>
              <Field title="Biaya tambahan (Rp)">
                <MoneyInput
                  name="fees"
                  value={d.fees}
                  change={(v) => patch({ fees: v || 0 })}
                />
              </Field>
              <div className="full stack">
                <h3>Item transaksi</h3>
                {items.map((it: Row, idx: number) => (
                  <div className="unitBlock stack" key={it.line || it.unit || idx}>
                    <div className="row">
                      <b>
                        {it.label || catalog.names[it.model] || it.unit}
                      </b>
                      <small>{shortIMEI(it.imei) || it.unit}</small>
                    </div>
                    <div className="formgrid">
                      <Field title="Harga jual (Rp)">
                        <MoneyInput
                          name={"price-" + idx}
                          required
                          value={it.price}
                          change={(v) =>
                            patch({
                              items: items.map((x: Row, i: number) =>
                                i === idx ? { ...x, price: v } : x,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field title="Garansi sampai">
                        <input
                          type="date"
                          min={d.date || r.date}
                          value={it.end || ""}
                          onChange={(e) =>
                            patch({
                              items: items.map((x: Row, i: number) =>
                                i === idx
                                  ? { ...x, end: e.target.value || "" }
                                  : x,
                              ),
                            })
                          }
                        />
                      </Field>
                    </div>
                  </div>
                ))}
                <div className="summaryItems stack">
                  <div className="row">
                    <span>Subtotal</span>
                    <b>{rupiah(subtotal)}</b>
                  </div>
                  <div className="row">
                    <span>Total transaksi baru</span>
                    <b>{rupiah(total)}</b>
                  </div>
                  <div className="row">
                    <span>Sudah dibayar</span>
                    <b>{rupiah(r.paid || 0)}</b>
                  </div>
                  <div className="row">
                    <span>Sisa tagihan</span>
                    <b>{rupiah(balance)}</b>
                  </div>
                </div>
              </div>
            </>
          )}
          {note}
        </>
      );
      break;
    }
    case "editReceipt":
      body = (
        <>
          {input("date", "date", false, "Tanggal masuk barang")}
          {select("supplier")}
          {note}
        </>
      );
      break;
    case "editReturn":
      body = (
        <>
          {r.refund > 0 &&
            select("account", catalog.options.account, "Rekening pengembalian")}
          {reason}
        </>
      );
      break;
    case "editWarranty":
      body = (
        <>
          {input("end", "date")}
          {active}
        </>
      );
      break;
    case "editTrade":
      body = (
        <>
          {select("model")}
          <Field title="IMEI · 4 digit">
            <input
              name="imei"
              pattern="[0-9]{4}"
              maxLength={4}
              value={shortIMEI(d.imei)}
              onChange={(e) => patch({ imei: e.target.value || null })}
            />
          </Field>
          {note}
        </>
      );
      break;
    case "pickReturn":
      body = (
        <div className="full">
          <Lookup
            kind="sales"
            choose={(s) =>
              !["Refunded", "Cancelled"].includes(s.status)
                ? open("return", s)
                : fail("Invoice sudah ditutup.")
            }
          />
        </div>
      );
      break;
    case "return":
      body = (
        <>
          <div className="full">
            {r.id} · Sudah dibayar {rupiah(r.paid)}
          </div>
          <Field title="Unit yang dikembalikan" full required>
            <Choose
              value={d.unit}
              placeholder="— Pilih unit —"
              options={d.items
                .filter((i: Row) => !i.returned)
                .map((i: Row) => ({
                  id: i.unit,
                  name:
                    i.label +
                    " · " +
                    (shortIMEI(i.imei) || i.unit.slice(-6)) +
                    " · " +
                    rupiah(i.net),
                }))}
              onChange={(unit) => {
                const suggested = Math.max(
                  0,
                  d.items.find((i: Row) => i.unit === unit).net - r.balance,
                );
                patch({
                  unit,
                  refund: d.doRefund ? suggested : 0,
                });
              }}
            />
          </Field>
          {input("date", "date", true, "Tanggal pengembalian")}
          <div className="full">
            <label className="remember">
              <input
                type="checkbox"
                checked={!!d.doRefund}
                onChange={(e) => {
                  const checked = e.target.checked;
                  const chosen = d.items.find((i: Row) => i.unit === d.unit);
                  const suggested = chosen
                    ? Math.max(0, chosen.net - r.balance)
                    : 0;
                  patch({
                    doRefund: checked,
                    refund: checked ? suggested : 0,
                  });
                }}
              />
              <b>Kembalikan uang ke pelanggan?</b>
            </label>
          </div>
          {d.doRefund && (
            <>
              <Field title="Nominal uang dikembalikan (Rp)" required>
                <MoneyInput
                  name="refund"
                  required
                  value={d.refund}
                  change={(v) => patch({ refund: v })}
                />
              </Field>
              {select(
                "account",
                catalog.options.account,
                "Ambil dari saldo rekening",
              )}
            </>
          )}
          {input("note", "text", true, "Alasan barang dikembalikan", true)}
        </>
      );
      break;
    case "payment":
    case "editPayment":
      body = (
        <>
          {a === "payment" && (
            <strong className="full">Sisa {rupiah(r.balance)}</strong>
          )}
          {date}
          <PaymentFields row={d} change={patch} date={d.date} />
        </>
      );
      break;
    case "acceptReturn":
      body = (
        <>
          {select(
            "target",
            [
              { id: "Available", name: "Masukkan lagi ke Stok Siap Jual" },
              { id: "Maintenance", name: "Masukkan ke Perbaikan" },
              { id: "Archived", name: "Simpan di Arsip Saja (tidak dijual)" },
            ],
            "Keputusan untuk unit ini",
          )}
          {d.target !== "Archived" && (
            <Field title="Harga modal baru unit (Rp)">
              <MoneyInput
                name="cost"
                value={d.cost}
                change={(v) => patch({ cost: v })}
              />
            </Field>
          )}
          {d.target !== "Archived" && (
            <small className="full">
              Otomatis diisi dari nominal uang yang dikembalikan ({rupiah(r.refund || 0)}
              ). Kamu bisa ubah agar modal stok sesuai nilai asli barang.
            </small>
          )}
          {reason}
        </>
      );
      break;
    case "approve":
      body = (
        <p className="full">
          {d.accept ? "Setujui" : "Tolak"} koreksi {shortIMEI(d.imei)} dari{" "}
          {format(catalog, "status", d.previous)} menjadi{" "}
          {format(catalog, "status", d.target)}? {d.note}
        </p>
      );
      break;
    case "purgeRecord":
      body = (
        <>
          <p className="full">
            Hapus permanen <b>{r.id}</b> yang berstatus Dibatalkan dari daftar?
            Catatan riwayat audit tetap tersimpan.
          </p>
          {note}
        </>
      );
      break;
    default:
      body = (
        <>
          <p className="full">
            {r.id} {danger ? "· Pembatalan akan disimpan dalam riwayat." : ""}
          </p>
          {a === "editReceipt" ? input("note") : reason}
        </>
      );
  }
  const block = busy || uploads > 0;
  return (
    <Modal
      title={titles[a] || a}
      wide={["receive", "editUnit", "count", "acceptTrade", "editSale"].includes(
        a,
      )}
      onClose={() => {
        if (!block) close();
      }}
    >
      <form
        className="editor"
        onSubmit={(e) => {
          e.preventDefault();
          if (block || a === "pickReturn") return;
          const final =
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
            "final";
          if (
            final &&
            !confirm(
              "Finalisasi sesi? Unit yang belum diperiksa akan tercatat kurang.",
            )
          )
            return;
          const data: Row = { ...d, final };
          if (a === "return" && !d.doRefund) data.refund = 0;
          delete data.doRefund;
          if (a !== "receive" && a !== "editSale") delete data.items;
          if (a === "editSale" && (r.returned || r.status === "Refunded")) {
            delete data.items;
            delete data.discount;
            delete data.fees;
          }
          if (a === "receive" && d.items.some((x: Row) => !x.model || !x.color))
            return fail("Isi model dan warna setiap unit.");
          if (a === "supplierReturn" && (!d.unit || !d.supplier))
            return fail("Pilih unit dan supplier.");
          if (a === "acceptTrade" && !d.color)
            return fail("Pilih warna HP lama.");
          save(
            a,
            data,
            a === "receive"
              ? () => sessionStorage.removeItem(draftKey)
              : undefined,
          );
        }}
      >
        <div className="padded dialogScroll">
          <div className="formgrid">{body}</div>
        </div>
        <div className="dialogFoot">
          {error && <Failure error={error} />}
          <div className="end">
            {a === "receive" && (
              <>
                <small>{draft}</small>
                <Button
                  disabled={block}
                  variant="ghost"
                  onClick={() => {
                    if (confirm("Hapus draf penerimaan?")) {
                      sessionStorage.removeItem(draftKey);
                      close();
                    }
                  }}
                >
                  Buang draf
                </Button>
              </>
            )}
            <Button disabled={block} onClick={close}>
              Batal
            </Button>
            {a !== "pickReturn" && (
              <Button
                type="submit"
                variant={danger ? "danger" : "primary"}
                disabled={block}
              >
                {block
                  ? "Memproses…"
                  : a === "count"
                    ? "Simpan draf"
                    : danger
                      ? "Konfirmasi"
                      : a === "approve"
                        ? "Setujui"
                        : "Simpan"}
              </Button>
            )}
            {a === "count" && (
              <Button type="submit" value="final" disabled={block}>
                Finalisasi
              </Button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
