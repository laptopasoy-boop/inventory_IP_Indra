import {
  useStore,
  Modal,
  format,
  Button,
  Badge,
  type Row,
  useRemote,
  Loading,
  Failure,
} from "./lib";
import { masters, rupiah, shortIMEI } from "../shared/meta";
import { labels, reportNames, fields } from "../shared/reports";
import { Exports } from "./Records";
function Related({ kind, params }: { kind: string; params: string }) {
  const { open, go, catalog } = useStore(),
    { data, error, retry } = useRemote("list/" + kind + "?size=6&" + params);
  return (
    <section className={kind === "movements" ? "related timeline" : "related"}>
      <div className="row">
        <h3>{kind === "movements" ? "Riwayat unit" : reportNames[kind]}</h3>
        {!!data?.stats.count && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              go(kind, Object.fromEntries(new URLSearchParams(params)))
            }
          >
            Semua ({data.stats.count})
          </Button>
        )}
      </div>
      {error ? (
        <Failure error={error} retry={retry} />
      ) : !data ? (
        <Loading />
      ) : !data.rows.length ? (
        <small>Belum ada data.</small>
      ) : (
        data.rows.map((r: Row) => (
          <button
            key={r.id}
            className="row linkrow"
            onClick={() => open("detail", { kind, record: r })}
          >
            <span>
              {format(catalog, "action", r.action || shortIMEI(r.imei) || r.id)}
            </span>
            <span>{r.date || r.createdAt?.slice(0, 10)}</span>
            <b>
              {r.total != null || r.amount != null
                ? rupiah(r.total ?? r.amount)
                : format(catalog, "status", r.status)}
            </b>
          </button>
        ))
      )}
    </section>
  );
}
export default function Detail({
  kind,
  record: r,
}: {
  kind: string;
  record: Row;
}) {
  const { catalog, can, close, go, open } = useStore();
  const admin = can("manage"),
    op = can("operations");
  const btn = (
    action: string,
    title: string,
    danger = false,
    extra: Row = {},
  ) => (
    <Button
      size="sm"
      variant={danger ? "danger" : "outline"}
      onClick={() => open(action, { ...r, kind, ...extra })}
    >
      {title}
    </Button>
  );
  const master = Object.hasOwn(masters, kind);
  const unit = ["units", "overview"].includes(kind),
    sale = ["sales", "profit", "outgoing"].includes(kind);
  const salesOpen = sale && !["Cancelled", "Refunded"].includes(r.status);
  const related: string[][] = unit
    ? [
        ["movements", "unit"],
        ["warranties", "unit"],
        ["returns", "unit"],
      ]
    : sale
      ? [
          ["payments", "sale"],
          ["returns", "sale"],
          ["warranties", "sale"],
        ]
      : kind === "account"
        ? [["payments", "account"]]
        : kind === "supplier"
          ? [
              ["incoming", "supplier"],
              ["units", "supplier"],
            ]
          : kind === "users"
            ? [["audit", "staff"]]
            : kind === "counts"
              ? [["lines", "session"]]
              : kind === "warranties"
                ? [["claims", "record"]]
                : kind === "incoming"
                  ? [["received", "receipt"]]
                  : [];
  const keys = Array.from(new Set([...fields(kind), ...Object.keys(r)])).filter(
    (k) =>
      r[k] != null &&
      r[k] !== "" &&
      ![
        "snapshot",
        "grade",
        "warranty",
        "accessories",
        "reservation",
        "stage",
        "previousDate",
        "age",
        "customer",
        "duration",
        "revoked",
        "version",
        "checked",
        "scans",
        "unitVersion",
        "photo",
        "items",
        "override",
        "active",
        "final",
        "lastDate",
        "line",
      ].includes(k),
  );
  return (
    <Modal
      className="sideDetail"
      title={reportNames[kind] || "Detail"}
      onClose={close}
      wide
    >
      <div className="padded stack dialogScroll">
        <div className="row">
          <b>{r.name || r.id}</b>
          {r.status && <Badge value={r.status} />}
        </div>
        <div className="tools">
          {master &&
            admin &&
            kind !== "condition" &&
            btn("master", "Edit data")}
          {kind === "users" &&
            admin &&
            btn("user", "Edit akun / reset kata sandi")}
          {unit && op && r.status === "Available" && (
            <>
              <Button
                size="sm"
                variant="primary"
                onClick={() => go("pos", { q: r.id })}
              >
                Jual unit
              </Button>
            </>
          )}
          {unit && op && r.status !== "Sold" && (
            <>
              {btn("editUnit", "Edit unit")}
              {r.receipt && btn("deleteUnit", "Batalkan unit", true)}
            </>
          )}
          {unit && op && r.status !== "Sold" && (
            <Button
              size="sm"
              onClick={() =>
                open("supplierReturn", {
                  unit: r.id,
                  unitVersion: r.version,
                  selected: catalog.names[r.model] + " · " + r.id,
                  supplier: r.supplier,
                  refund: r.cost,
                })
              }
            >
              Retur ke supplier
            </Button>
          )}
          {unit && op && !["Sold", "Transit"].includes(r.status) && (
            <>
              <Button
                size="sm"
                onClick={() => open("transfer", { units: [r.id] })}
              >
                Pindah gudang
              </Button>
              <Button size="sm" onClick={() => open("adjust", { unit: r.id })}>
                Ubah status unit
              </Button>
            </>
          )}
          {kind === "incoming" && op && r.status === "Final" && (
            <>
              {btn("editReceipt", "Edit penerimaan")}
              {btn("cancelIn", "Batalkan penerimaan", true)}
            </>
          )}
          {sale && <Exports kind="sales" filters={{}} invoice={r} />}
          {salesOpen && op && (
            <>
              {btn("editSale", "Edit transaksi")}
              {r.balance > 0 && btn("payment", "Bayar cicilan")}
              {btn("return", "Retur unit")}
              {!r.returned && btn("void", "Batalkan invoice", true)}
            </>
          )}
          {kind === "counts" &&
            r.status === "Draft" &&
            op &&
            btn("count", "Lanjutkan cek fisik")}
          {kind === "counts" &&
            op &&
            btn("deleteCount", "Hapus sesi", true)}
          {kind === "adjustments" && r.status === "Pending" && admin && (
            <>
              {btn("approve", "Setujui", false, { accept: true })}
              {btn("approve", "Tolak", true, { accept: false })}
            </>
          )}
          {kind === "payments" &&
            op &&
            r.sale &&
            r.amount > 0 &&
            r.method &&
            r.method !== "payment_methods-7" &&
            r.status !== "Cancelled" && (
              <>
                {btn("editPayment", "Edit pembayaran")}
                {btn("cancelPayment", "Batalkan pembayaran", true)}
              </>
            )}
          {kind === "payments" && r.sale && (
            <Button size="sm" onClick={() => go("outgoing", { q: r.sale })}>
              Buka invoice
            </Button>
          )}
          {kind === "returns" && op && r.status !== "Cancelled" && (
            <>
              {r.direction !== "Supplier" &&
                r.status !== "Approved" &&
                btn("acceptReturn", "Tentukan status unit")}
              {btn("editReturn", "Edit retur")}
              {r.status !== "Approved" &&
                btn("cancelReturn", "Batalkan retur", true)}
            </>
          )}
          {kind === "claims" && op && r.status !== "Cancelled" && (
            <>
              {btn("editClaim", "Edit klaim")}
              {btn("cancelClaim", "Batalkan klaim", true)}
            </>
          )}
          {kind === "warranties" &&
            op &&
            ["Active", "Expired"].includes(r.status) &&
            btn("editWarranty", "Edit / cabut garansi")}
          {kind === "trades" &&
            r.status === "Under Inspection" &&
            op &&
            btn("editTrade", "Edit HP lama")}
          {kind === "trades" && (
            <Button size="sm" onClick={() => go("outgoing", { q: r.sale })}>
              Buka invoice
            </Button>
          )}
          {kind === "trades" &&
            r.status === "Under Inspection" &&
            op &&
            btn("acceptTrade", "Inspeksi dan terima")}
          {kind === "warranties" &&
            r.status === "Active" &&
            op &&
            btn("claim", "Catat klaim")}
          {op &&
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
            ].includes(kind) &&
            btn("purgeRecord", "Hapus permanen", true)}
          {kind === "lines" && r.unit && r.difference !== 0 && op && (
            <Button
              onClick={() =>
                open("adjust", { unit: r.unit, note: "Opname " + r.session })
              }
            >
              Ajukan koreksi
            </Button>
          )}
        </div>
        {r.photo && (
          <img src={"/api/photos/" + r.photo} className="detailPhoto" />
        )}
        <div className="details">
          {keys.map((k) => (
            <div key={k} className={typeof r[k] === "object" ? "full" : ""}>
              <small>{labels[k] || k}</small>
              {typeof r[k] === "object" ? (
                <pre>{JSON.stringify(r[k], null, 2)}</pre>
              ) : (
                <span>{format(catalog, k, r[k])}</span>
              )}
            </div>
          ))}
        </div>
        {r.items?.map((i: Row) => (
          <div className="row lineitem" key={i.unit || i.id}>
            <div>
              <b>
                {i.label || catalog.names[i.model]}{" "}
                {i.returned ? "· Retur" : ""}
              </b>
              <small>
                {[
                  shortIMEI(i.imei),
                  i.unit || i.id,
                  i.end && !i.returned ? "Garansi s.d. " + i.end : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
            <b>{rupiah(i.price ?? i.cost)}</b>
          </div>
        ))}
        {related.map(([k, v]) => (
          <Related key={k} kind={k} params={v + "=" + r.id} />
        ))}
      </div>
    </Modal>
  );
}
