import { useState } from "react";
import { today, rupiah, permits, type Row } from "../shared/meta";
import { actions } from "../shared/reports";
import {
  Button,
  Choose,
  Failure,
  Field,
  Modal,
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
                {r.imei || r.id} ·{" "}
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
    if (!/^\d{15}$/.test(value)) {
      fail("IMEI harus 15 digit.");
      return;
    }
    const hit = rows.find((i) => i.imei2 === value);
    patch({ scans: [...new Set([...d.scans, hit?.imei || value])] });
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
              .filter((x) => !q || x.imei.includes(q) || x.imei2?.includes(q))
              .map((x) => {
                const found =
                  d.scans.includes(x.imei) || d.scans.includes(x.imei2);
                return (
                  <div className="row" key={x.imei}>
                    <div>
                      {catalog.names[x.model]}
                      <small>{x.imei}</small>
                    </div>
                    <div className="tools">
                      <Button
                        size="sm"
                        variant={found ? "primary" : "outline"}
                        onClick={() => scan(x.imei)}
                      >
                        Ada
                      </Button>
                      <Button
                        size="sm"
                        variant={
                          !found && d.checked.includes(x.imei)
                            ? "danger"
                            : "outline"
                        }
                        onClick={() =>
                          patch({
                            checked: [...new Set([...d.checked, x.imei])],
                            scans: d.scans.filter(
                              (i: string) => i !== x.imei && i !== x.imei2,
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
  receive: "Penerimaan barang",
  pickReturn: "Pilih invoice untuk retur",
  user: "Akun pengguna",
  master: "Data master",
  count: "Pemeriksaan stok",
  return: "Retur penjualan",
  adjust: "Pengajuan koreksi",
};
export default function Editor({
  action: a,
  row: r,
}: {
  action: string;
  row: Row;
}) {
  const { catalog, close, open } = useStore();
  const [d, set] = useState<Row>(() => {
    const data: Row = {
      ...r,
      date: a === "count" && r.date ? r.date : today(),
      active: r.status !== "Inactive",
      items: r.items || [{}],
      role: r.role || "staff",
      scans: r.scans || [],
      checked: r.checked || [],
      units: r.units || [],
      until: today(),
      override: r.override || ["operations", "reports"],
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
      ].includes(a)
    )
      data.note = "";
    if (a === "payment") data.amount = r.balance;
    if (a === "acceptTrade") {
      data.cost = r.value;
      data.note = "";
    }
    if (a === "transfer") data.units = r.units || [];
    return data;
  });
  const [uploads, upload] = useState(0),
    { save, error, fail, busy } = useSubmit();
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
    ["void", "cancelIn", "deleteUnit", "release"].includes(a) ||
    (a === "approve" && !d.accept);
  const multi = a === "transfer";
  let body;
  switch (a) {
    case "master":
    case "settings":
      body = (
        <>
          {input("name")}
          {(["customer", "supplier"].includes(d.kind) || a === "settings") && (
            <>
              {input("phone", "tel", a !== "settings")}
              {input("address", "text", false, "address", true)}
            </>
          )}
          {d.kind === "warranty" && input("duration", "number")}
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
            { id: "staff", name: "Staff" },
            { id: "admin", name: "Administrator" },
          ])}
          {active}
          {d.role === "staff" && (
            <div className="full stack">
              <h3>Izin pengguna</h3>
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
                      "Input operasional",
                      "Pusat laporan & ekspor",
                      "Laba kotor",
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
          {date}
          {select("supplier")}
          {note}
          <div className="full">
            <Repeater
              items={d.items}
              change={(items) => patch({ items })}
              busy={pending}
              fail={fail}
            />
          </div>
        </>
      );
      break;
    case "editUnit":
    case "acceptTrade":
      body = (
        <>
          {a === "acceptTrade" && select("supplier")}
          <div className="full">
            <UnitFields
              d={d}
              onChange={set}
              busy={pending}
              locked={
                a === "editUnit"
                  ? [
                      "location",
                      ...(d.version > 1 || d.trade
                        ? ["imei", "imei2", "cost"]
                        : []),
                    ]
                  : ["model", "imei", "cost"]
              }
            />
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
    case "reserve":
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
              filters={a === "reserve" ? { status: "Available" } : { stock: 1 }}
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
          {a === "reserve" ? (
            <>
              {select("customer")}
              {input("until", "date")}
              {note}
            </>
          ) : a === "transfer" ? (
            <>
              {date}
              {select("destination", catalog.options.location)}
              {note}
            </>
          ) : (
            <>
              {select(
                "target",
                ["Available", "Damaged", "Under Inspection"],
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
            {r.id} · Dibayar {rupiah(r.paid)}
          </div>
          <Field title="Unit retur" full>
            <Choose
              value={d.unit}
              options={d.items
                .filter((i: Row) => !i.returned)
                .map((i: Row) => ({
                  id: i.unit,
                  name: i.label + " · " + i.imei + " · " + rupiah(i.net),
                }))}
              onChange={(unit) =>
                patch({
                  unit,
                  refund: Math.max(
                    0,
                    d.items.find((i: Row) => i.unit === unit).net - r.balance,
                  ),
                })
              }
            />
          </Field>
          {select("returnReason")}
          {select("condition")}
          {input("refund", "number")}
          {reason}
        </>
      );
      break;
    case "payment":
      body = (
        <>
          <strong className="full">Sisa {rupiah(r.balance)}</strong>
          {date}
          {select(
            "method",
            catalog.options.method.filter(
              (o: Row) => o.id !== "payment_methods-7",
            ),
          )}
          {input("amount", "number")}
        </>
      );
      break;
    case "acceptReturn":
      body = (
        <>
          {select(
            "target",
            ["Available", "Damaged", "Under Inspection"],
            "Hasil inspeksi",
          )}
          {reason}
        </>
      );
      break;
    case "approve":
      body = (
        <p className="full">
          {d.accept ? "Setujui" : "Tolak"} koreksi {d.imei} dari{" "}
          {format(catalog, "status", d.previous)} menjadi{" "}
          {format(catalog, "status", d.target)}? {d.note}
        </p>
      );
      break;
    case "release":
      body = (
        <p className="full">
          Lepaskan reservasi {r.id} dan kembalikan unit ke stok tersedia?
        </p>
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
      wide={["receive", "editUnit", "count", "acceptTrade"].includes(a)}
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
          if (a !== "receive") delete data.items;
          save(a, data);
        }}
      >
        <div className="padded dialogScroll">
          <div className="formgrid">{body}</div>
        </div>
        <div className="dialogFoot">
          {error && <Failure error={error} />}
          <div className="end">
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
