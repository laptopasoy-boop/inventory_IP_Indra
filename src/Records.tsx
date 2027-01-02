import {
  InventoryBar,
  Board,
  UnitCell,
  UnitMenu,
  useInventory,
} from "./Inventory";
import { Modal } from "./lib";
import { useState, Fragment, useEffect } from "react";
import {
  ArrowUp,
  ArrowDown,
  FileDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  SlidersHorizontal,
  ArrowLeft,
  FileText,
  ArrowRightLeft,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";
import { masters, states, type Row } from "../shared/meta";
import {
  fields,
  labels,
  monetary,
  reportNames,
  reports,
  dateLabel,
} from "../shared/reports";
import {
  useStore,
  Button,
  Choose,
  Badge,
  Field,
  Failure,
  Loading,
  Empty,
  Range,
  SearchBox,
  format,
  useRemote,
  query,
  useDebounce,
} from "./lib";
const add: Record<string, [string, string]> = {
  units: ["receive", "Tambah unit"],
  incoming: ["receive", "Barang masuk"],
  outgoing: ["pos", "Penjualan baru"],
  sales: ["pos", "Penjualan baru"],
  counts: ["count", "Cek fisik baru"],
  adjustments: ["adjust", "Ubah status unit"],
  transfers: ["transfer", "Pindah gudang"],
  returns: ["pickReturn", "Retur baru"],
  trades: ["pos", "Tukar tambah"],
  users: ["user", "Tambah pengguna"],
};
const scopes: Record<string, string> = {
  units: "location supplier model type",
  overview: "location supplier model type",
  incoming: "supplier model location type",
  outgoing: "location supplier model type",
  sales: "location supplier model type",
  profit: "location supplier model type",
  payments: "account method",
  counts: "location",
  lines: "location model",
  adjustments: "location model",
  transfers: "location model",
  returns: "location model",
  warranties: "location model",
  trades: "model",
  claims: "",
  movements: "location model",
};
const statusMap: Record<string, string[]> = {
  units: states,
  counts: ["Draft", "Final"],
  lines: ["Belum diperiksa", "Sesuai", "Kurang", "Lebih"],
  adjustments: ["Pending", "Approved", "Rejected"],
  returns: ["Pending", "Approved", "Archived", "Cancelled"],
  warranties: ["Active", "Expired", "Cancelled"],
  trades: ["Under Inspection", "Approved", "Cancelled"],
  sales: ["Paid", "Unpaid", "Partial", "Refunded", "Cancelled"],
  payments: ["Paid", "Scheduled", "Refunded", "Cancelled"],
  outgoing: ["Paid", "Unpaid", "Partial", "Refunded", "Cancelled"],
  incoming: ["Final", "Cancelled"],
};
export function Exports({
  kind,
  filters,
  invoice,
}: {
  kind: string;
  filters: Row;
  invoice?: Row;
}) {
  const { catalog, notify, can } = useStore(),
    [busy, set] = useState(false),
    [preview, show] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  async function download(type: string) {
    set(true);
    try {
      const { download } = await import("./download");
      const url = await download(kind, filters, type, catalog, invoice);
      if (url) show(url);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      set(false);
    }
  }
  if (!invoice && !can("reports")) return null;
  return (
    <>
      {invoice &&
        invoice.status !== "Cancelled" &&
        invoice.phone &&
        can("operations") && (
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() => download("preview")}
          >
            Pratinjau & kirim WhatsApp
          </Button>
        )}
      {preview && invoice && (
        <Modal title="Pratinjau invoice" onClose={() => show("")} wide>
          <iframe
            className="invoicePreview"
            title="Invoice PDF"
            src={preview}
          />
          <div className="dialogFoot row">
            <a href={preview} target="_blank" rel="noreferrer">
              Buka PDF
            </a>
            <Button
              disabled={busy}
              variant="primary"
              onClick={() => download("wa")}
            >
              Lanjut ke WhatsApp
            </Button>
          </div>
        </Modal>
      )}
      {(invoice ? ["pdf", "print"] : ["pdf", "csv"]).map((t) => (
        <Button key={t} disabled={busy} size="sm" onClick={() => download(t)}>
          <FileDown />
          {t === "print" ? "Cetak" : t.toUpperCase()}
        </Button>
      ))}
    </>
  );
}
export default function Records({
  kind,
  params,
  report = false,
  master = false,
  embedded = false,
}: {
  kind: string;
  params: Row;
  report?: boolean;
  master?: boolean;
  embedded?: boolean;
}) {
  const { catalog, can, open, go } = useStore();
  const defaults: Row = {
    ...(kind === "warranties" && !report && !embedded && !params.archive
      ? { status: "Active" }
      : {}),
    ...(kind === "returns" &&
    !report &&
    !embedded &&
    !params.archive &&
    !params.direction &&
    !params.status
      ? { status: "Pending" }
      : {}),
    ...params,
    sort: "date",
    dir: params.dir || "desc",
    report: report ? "1" : "",
    page: 1,
  };
  const [f, set] = useState<Row>({
      ...defaults,
    }),
    [q, search] = useState(params.q || ""),
    [advanced, toggle] = useState(report),
    [bulk, select] = useState<string[]>([]);
  const term = useDebounce(q),
    filters = { ...f, q: term },
    path = "list/" + kind + "?" + query(filters);
  const { data, error, retry } = useRemote(path);
  const rows: Row[] = data?.rows || [],
    stats = data?.stats || {},
    totalPages = Math.ceil(stats.count / (data?.size || 12)) || 1;
  function update(p: Row) {
    set({ ...f, page: 1, ...p });
    select([]);
  }
  const isMaster = Object.hasOwn(masters, kind);
  const create = isMaster
    ? can("manage")
      ? ["master", "Tambah data"]
      : null
    : add[kind];
  const status =
    statusMap[kind] ||
    (isMaster || kind === "users" ? ["Active", "Inactive"] : []);
  const fieldsShown = fields(kind).filter(
    (k) => k !== "profit" || can("finance"),
  );
  const v = useInventory(kind === "units" && !report && !embedded, fieldsShown);
  const columns = v.active
    ? fieldsShown.filter((k) => !v.hidden.includes(k))
    : report
      ? fieldsShown
      : fieldsShown.slice(0, kind === "units" ? 9 : kind === "returns" ? 9 : 8);
  const multi = !report && kind === "units" && can("operations");
  const nominal =
    !can("finance") &&
    ["outgoing", "sales", "payments", "profit"].includes(kind)
      ? []
      : fieldsShown.filter(
          (k) => monetary.includes(k) && stats[k] !== undefined,
        );
  const related = { ...filters, kind, report: undefined };
  const label =
    report && reports[kind] ? reports[kind] : reportNames[kind] || kind;
  const links: Record<string, string> = [
    "units",
    "overview",
    "counts",
    "adjustments",
    "transfers",
    "lines",
  ].includes(kind)
    ? {
        units: "Semua unit",
        overview: "Ringkasan stok",
        counts: "Cek fisik stok",
        adjustments: "Ubah status",
        transfers: "Pindah gudang",
      }
    : ["payments", "account", "method"].includes(kind)
      ? {
          account: "Kas & rekening",
          payments: "Mutasi",
          method: "Metode pembayaran",
        }
      : {};
  const tab = (k: string, v: string, params: Row = {}, on = k === kind) => (
    <Button
      key={v}
      variant={on ? "primary" : "outline"}
      size="sm"
      onClick={() => go(k, params)}
    >
      {v}
    </Button>
  );
  const sortable = [
    "units",
    "incoming",
    "outgoing",
    "sales",
    "sold",
    "received",
    "shipped",
    "overview",
    "profit",
  ].includes(kind);
  const title = master
    ? "Data Master"
    : kind === "units" && !report
      ? "Stok Unit"
      : label;
  const chooseStatus = (r: Row) =>
    ["Available", "Maintenance", "Damaged", "Under Inspection"].includes(
      r.status,
    );
  const all = rows.filter(chooseStatus).map((r) => r.id);
  return (
    <>
      {!embedded && (
        <div className="pageHead">
          <div>
            {report && (
              <button className="back" onClick={() => go("reports")}>
                <ArrowLeft /> Pusat Laporan
              </button>
            )}
            <h1>{title}</h1>
            <p>
              {report
                ? "Pratinjau · " +
                  (f.from || "Awal") +
                  " — " +
                  (f.to || "Sekarang")
                : kind === "units"
                  ? "Status, harga katalog dan tanggal masuk per unit."
                  : master
                    ? "Pilihan untuk transaksi dan inventory."
                    : "Lihat rincian dan tindakan dengan memilih baris."}
            </p>
          </div>
          <div className="tools">
            {!report &&
              can("reports") &&
              reports[kind === "outgoing" ? "sales" : kind] && (
                <Button
                  onClick={() =>
                    go("reports", {
                      ...related,
                      kind: kind === "outgoing" ? "sales" : kind,
                    })
                  }
                >
                  <FileText />
                  Laporan
                </Button>
              )}
            {!report &&
              create &&
              (can("operations") || isMaster) &&
              kind !== "condition" && (
                <Button
                  variant="primary"
                  onClick={() =>
                    create[0] === "pos"
                      ? go("pos")
                      : open(
                          kind === "returns" && f.direction === "Supplier"
                            ? "supplierReturn"
                            : create[0],
                          { kind },
                        )
                  }
                >
                  <Plus />
                  {kind === "returns" && f.direction === "Supplier"
                    ? "Retur ke supplier"
                    : create[1]}
                </Button>
              )}
            {report && data && <Exports kind={kind} filters={filters} />}
          </div>
        </div>
      )}
      {master && (
        <div className="mastertabs">
          {Object.entries(masters)
            .filter(([k]) => k !== "account" || can("finance"))
            .map(([k, v]) => (
              <Button
                key={k}
                size="sm"
                variant={k === kind ? "primary" : "outline"}
                onClick={() => go("master", { kind: k })}
              >
                {v}
              </Button>
            ))}
        </div>
      )}
      {!report && !embedded && (
        <div className="tools shortcuts">
          {!master &&
            Object.entries(links)
              .filter(([k]) => k !== "account" || can("finance"))
              .map(([k, v]) => tab(k, v))}
          {kind === "returns" && (
            <>
              {tab(
                "returns",
                "Menunggu persetujuan",
                { status: "Pending" },
                f.status === "Pending" && !f.direction && !f.archive,
              )}
              {tab(
                "returns",
                "Dari pelanggan",
                { direction: "Customer" },
                f.direction === "Customer",
              )}
              {tab(
                "returns",
                "Ke supplier",
                { direction: "Supplier" },
                f.direction === "Supplier",
              )}
              {tab(
                "returns",
                "Arsip selesai",
                { archive: 1 },
                !!f.archive,
              )}
            </>
          )}
          {kind === "warranties" && (
            <>
              {tab("warranties", "Masih aktif", {}, !f.archive)}
              {tab("warranties", "Arsip garansi", { archive: 1 }, !!f.archive)}
            </>
          )}
          {kind === "payments" &&
            tab("payments", "Menunggu cair", { pending: 1 }, !!f.pending)}
          {kind === "history" &&
            ["sales", "payments", "movements", "cancelled"].map((k) => (
              <Button key={k} size="sm" onClick={() => go(k)}>
                {reportNames[k]}
              </Button>
            ))}
          {["outgoing", "sales"].includes(kind) && (
            <>
              {tab(
                "outgoing",
                "Belum lunas",
                {},
                !f.archive && !f.cancelled && !f.all,
              )}
              {tab(
                "outgoing",
                "Arsip lunas",
                { archive: 1 },
                !!f.archive,
              )}
              {tab(
                "outgoing",
                "Arsip batal / retur",
                { cancelled: 1 },
                !!f.cancelled,
              )}
              {tab(
                "outgoing",
                "Semua periode",
                { all: 1, ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}) },
                !!f.all,
              )}
              {tab("payments", "Pembayaran")}
            </>
          )}
          {kind === "counts" && (
            <Button size="sm" onClick={() => go("lines")}>
              Hasil per IMEI
            </Button>
          )}
          {kind === "warranties" && (
            <Button size="sm" onClick={() => go("claims")}>
              Riwayat klaim
            </Button>
          )}
        </div>
      )}
      {!embedded && !report && kind === "account" && (
        <p className="financeNote">
          Saldo catatan toko meliputi saldo awal, dana yang sudah cair, dan
          refund. Pencairan dihitung otomatis berdasarkan tanggal WIB. Tidak
          tersambung langsung ke bank.
        </p>
      )}
      {(f.dueBefore || f.endBefore || f.settling || f.calendar) && (
        <div className="row financeNote">
          <span>
            {f.dueBefore
              ? "Tagihan sampai " + f.dueBefore
              : f.endBefore
                ? "Garansi berakhir sampai " + f.endBefore
                : f.settling
                  ? "Pencairan hari ini dan besok"
                  : "Jadwal " + f.calendar}
          </span>
          <Button size="sm" onClick={() => go(kind)}>
            Semua data
          </Button>
        </div>
      )}
      <section className="panel records">
        <div className="tools filters">
          <SearchBox
            value={q}
            change={(v) => {
              search(v);
              update({});
            }}
            placeholder={
              kind === "units" ? "Cari IMEI, model, nomor seri…" : "Cari data…"
            }
          />
          {report ? (
            <div className="datePair">
              {["from", "to"].map((k) => (
                <label key={k}>
                  {k === "from" ? "Dari tanggal" : "Sampai tanggal"}
                  <input
                    name={k}
                    type="date"
                    value={f[k] || ""}
                    onChange={(e) => update({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          ) : (
            !embedded && !isMaster && <Range value={f} change={update} />
          )}
          <Button onClick={() => toggle(!advanced)}>
            <SlidersHorizontal />
            Filter
          </Button>
          {!report &&
            ["units", "incoming", "counts"].includes(kind) &&
            data && <Exports kind={kind} filters={filters} />}
        </div>
        {v.active && (
          <InventoryBar
            v={v}
            filters={{ ...f, q }}
            apply={(x) => {
              set({ ...x, page: 1 });
              search(x.q || "");
              toggle(true);
              select([]);
            }}
          />
        )}
        {advanced && (
          <div className="filters moreFilters">
            {(scopes[kind] || "")
              .split(" ")
              .filter(Boolean)
              .map((k) => (
                <Field title={k} key={k}>
                  <Choose
                    options={catalog.options[k].map((o: Row) => ({
                      ...o,
                      status: "",
                    }))}
                    value={f[k]}
                    onChange={(v) => update({ [k]: v })}
                    clear
                    placeholder="Semua"
                  />
                </Field>
              ))}
            <Field title="Petugas">
              <Choose
                options={catalog.options.users}
                clear
                value={f.staff}
                placeholder="Semua"
                onChange={(v) => update({ staff: v })}
              />
            </Field>
            {status.length > 0 && (
              <Field title="Status">
                <Choose
                  options={status}
                  clear
                  value={f.status}
                  placeholder="Semua"
                  onChange={(v) => update({ status: v })}
                />
              </Field>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                set({ ...defaults, q: "" });
                search("");
                select([]);
              }}
            >
              Atur ulang
            </Button>
          </div>
        )}
        {multi && !!bulk.length && (
          <div className="tools filters">
            <b>{bulk.length} dipilih</b>
            <Button size="sm" onClick={() => open("transfer", { units: bulk })}>
              <ArrowRightLeft />
              Pindahkan
            </Button>
            <Button variant="ghost" size="sm" onClick={() => select([])}>
              Batal
            </Button>
          </div>
        )}
        {(report ||
          (!embedded && ["sales", "outgoing", "payments"].includes(kind))) &&
          data && (
            <div className="summary">
              <div>
                <small>Jumlah data</small>
                <b>{stats.count}</b>
              </div>
              {nominal.map((k) => (
                <div key={k}>
                  <small>{labels[k]}</small>
                  <b>{format(catalog, k, stats[k])}</b>
                </div>
              ))}
            </div>
          )}
        {error ? (
          <Failure error={error} retry={retry} />
        ) : !data ? (
          <Loading />
        ) : !rows.length ? (
          <Empty
            text={
              q
                ? "Tidak ada data yang cocok."
                : "Belum ada data untuk pilihan ini."
            }
          />
        ) : v.active && v.view !== 0 ? (
          <Board v={v} rows={rows} />
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {multi && (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua di halaman ini"
                        checked={
                          !!all.length && all.every((key) => bulk.includes(key))
                        }
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...new Set([...bulk, ...all])]
                              : bulk.filter((key) => !all.includes(key)),
                          )
                        }
                      />
                    </th>
                  )}
                  {columns.map((k) => (
                    <th key={k}>
                      {k === "date" && sortable ? (
                        <button
                          aria-label={"Urutkan " + dateLabel(kind)}
                          onClick={() =>
                            update({
                              sort: "date",
                              dir: f.dir === "asc" ? "desc" : "asc",
                            })
                          }
                        >
                          {dateLabel(kind)}
                          {f.dir === "asc" ? (
                            <ArrowUp className="sorted" />
                          ) : (
                            <ArrowDown className="sorted" />
                          )}
                        </button>
                      ) : (
                        labels[k] || k
                      )}
                    </th>
                  ))}
                  <th className="actionsCol">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const tr = (
                    <tr
                      key={r.id + i}
                      onClick={() => open("detail", { kind, record: r })}
                    >
                      {multi && (
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={"Pilih " + r.id}
                            disabled={!chooseStatus(r)}
                            checked={bulk.includes(r.id)}
                            onChange={(e) =>
                              select(
                                e.target.checked
                                  ? [...bulk, r.id]
                                  : bulk.filter((key) => key !== r.id),
                              )
                            }
                          />
                        </td>
                      )}
                      {columns.map((k) => (
                        <td
                          key={k}
                          className={monetary.includes(k) ? "amount" : ""}
                        >
                          {(() => {
                            const val =
                              k === "status" ? (
                                <Badge value={r.status} />
                              ) : (
                                <span title={format(catalog, k, r[k])}>
                                  {k === "model" && r.photo && (
                                    <img
                                      className="tiny"
                                      src={"/api/photos/" + r.photo}
                                    />
                                  )}
                                  {format(catalog, k, r[k])}
                                </span>
                              );
                            return v.active ? (
                              <UnitCell r={r} k={k} v={v}>
                                {val}
                              </UnitCell>
                            ) : (
                              val
                            );
                          })()}
                        </td>
                      ))}
                      <td className="rowActions">
                        <div className="actionGroup">
                          {v.active && (
                            <button
                              type="button"
                              title="Ringkasan cepat"
                              aria-label="Ringkasan unit"
                              aria-expanded={v.expanded === r.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                v.expand(v.expanded === r.id ? "" : r.id);
                              }}
                            >
                              <Plus />
                            </button>
                          )}
                          <button
                            type="button"
                            className="quickView"
                            title="Preview / Detail"
                            aria-label={"Detail " + r.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              open("detail", { kind, record: r });
                            }}
                          >
                            <Eye />
                          </button>
                          {!report &&
                            (can("operations") || can("manage")) &&
                            (() => {
                              const isAdmin = can("manage");
                              const isOp = can("operations") || isAdmin;
                              const editAct =
                                isOp &&
                                ["sales", "outgoing", "profit"].includes(
                                  kind,
                                ) &&
                                !["Cancelled", "Refunded"].includes(r.status)
                                  ? "editSale"
                                  : isOp &&
                                      kind === "incoming" &&
                                      r.status === "Final"
                                    ? "editReceipt"
                                    : isOp &&
                                        ["units", "overview"].includes(kind) &&
                                        r.status !== "Sold"
                                      ? "editUnit"
                                      : isOp &&
                                          kind === "payments" &&
                                          r.sale &&
                                          r.amount > 0 &&
                                          r.method &&
                                          r.method !== "payment_methods-7" &&
                                          r.status !== "Cancelled"
                                        ? "editPayment"
                                        : isOp &&
                                            kind === "returns" &&
                                            r.status !== "Cancelled"
                                          ? "editReturn"
                                          : isOp &&
                                              kind === "trades" &&
                                              r.status === "Under Inspection"
                                            ? "editTrade"
                                            : isOp &&
                                                kind === "warranties" &&
                                                ["Active", "Expired"].includes(
                                                  r.status,
                                                )
                                              ? "editWarranty"
                                              : isOp &&
                                                  kind === "claims" &&
                                                  r.status !== "Cancelled"
                                                ? "editClaim"
                                                : isOp &&
                                                    kind === "counts" &&
                                                    r.status === "Draft"
                                                  ? "count"
                                                  : isAdmin && kind === "users"
                                                    ? "user"
                                                    : isAdmin &&
                                                        isMaster &&
                                                        kind !== "condition"
                                                      ? "master"
                                                      : "";
                              const delAct =
                                isOp &&
                                ["sales", "outgoing", "profit"].includes(
                                  kind,
                                ) &&
                                !["Cancelled", "Refunded"].includes(r.status) &&
                                !r.returned
                                  ? "void"
                                  : isOp &&
                                      kind === "incoming" &&
                                      r.status === "Final"
                                    ? "cancelIn"
                                    : isOp &&
                                        kind === "payments" &&
                                        r.sale &&
                                        r.amount > 0 &&
                                        r.method &&
                                        r.method !== "payment_methods-7" &&
                                        r.status !== "Cancelled"
                                      ? "cancelPayment"
                                      : isOp &&
                                          kind === "returns" &&
                                          r.status !== "Cancelled" &&
                                          r.status !== "Approved"
                                        ? "cancelReturn"
                                        : isOp && kind === "counts"
                                          ? "deleteCount"
                                          : isOp &&
                                              ["units", "overview"].includes(
                                                kind,
                                              ) &&
                                              r.receipt &&
                                              r.status !== "Sold"
                                            ? "deleteUnit"
                                            : isOp &&
                                                kind === "claims" &&
                                                r.status !== "Cancelled"
                                              ? "cancelClaim"
                                              : isOp &&
                                                  r.status === "Cancelled" &&
                                                  [
                                                    "incoming",
                                                    "sales",
                                                    "outgoing",
                                                    "profit",
                                                    "payments",
                                                    "returns",
                                                    "claims",
                                                    "trades",
                                                  ].includes(kind)
                                                ? "purgeRecord"
                                                : "";
                              return (
                                <>
                                  {editAct && (
                                    <button
                                      type="button"
                                      className="quickEdit"
                                      title="Edit data"
                                      aria-label={"Edit " + r.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        open(editAct, { ...r, kind });
                                      }}
                                    >
                                      <Pencil />
                                    </button>
                                  )}
                                  {delAct && (
                                    <button
                                      type="button"
                                      className="quickDelete"
                                      title="Hapus / Batalkan"
                                      aria-label={"Hapus " + r.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        open(delAct, { ...r, kind });
                                      }}
                                    >
                                      <Trash2 />
                                    </button>
                                  )}
                                </>
                              );
                            })()}
                        </div>
                      </td>
                    </tr>
                  );
                  return v.active ? (
                    <Fragment key={r.id}>
                      <UnitMenu r={r}>{tr}</UnitMenu>
                      {v.expanded === r.id && (
                        <tr>
                          <td colSpan={columns.length + (multi ? 2 : 1)}>
                            <div className="tools">
                              {[
                                "supplier",
                                "location",
                                "condition",
                                "note",
                              ].map((k) => (
                                <span key={k}>
                                  {labels[k]} · {format(catalog, k, r[k])}
                                </span>
                              ))}
                              {can("operations") &&
                                r.status === "Available" && (
                                  <Button
                                    size="sm"
                                    onClick={() => go("pos", { q: r.id })}
                                  >
                                    Jual unit
                                  </Button>
                                )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ) : (
                    tr
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="row footer">
          <small>
            {stats.count || 0} data · Halaman {f.page} dari {totalPages}
          </small>
          <div className="tools">
            <Button
              size="icon"
              disabled={f.page <= 1}
              onClick={() => set({ ...f, page: f.page - 1 })}
              aria-label="Sebelumnya"
            >
              <ChevronLeft />
            </Button>
            <Button
              size="icon"
              disabled={f.page >= totalPages}
              onClick={() => set({ ...f, page: f.page + 1 })}
              aria-label="Berikutnya"
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </section>
      {report && (
        <p className="hint">
          Ekspor mencakup seluruh hasil filter. Untuk menjaga angka nol di awal
          IMEI, impor CSV di Excel melalui Data → Dari Teks/CSV lalu tentukan
          tipe kolom IMEI sebagai Teks. Nilai dibatalkan tidak masuk total.
        </p>
      )}
    </>
  );
}
