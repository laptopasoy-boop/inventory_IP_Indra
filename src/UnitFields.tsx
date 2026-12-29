import { useRef, useState } from "react";
import { Button, Field, Photo, Choose, useStore, type Row } from "./lib";
import { labels } from "../shared/reports";
import { Plus, Trash2, Download, FileUp } from "lucide-react";
export const unitFields = [
  "model",
  "capacity",
  "color",
  "type",
  "grade",
  "condition",
  "imei",
  "imei2",
  "serial",
  "battery",
  "cost",
  "recommended",
  "location",
  "warranty",
  "accessories",
  "note",
];
const numeric = ["cost", "recommended", "battery"];
export function UnitFields({
  d,
  onChange,
  busy,
  locked = [],
}: {
  d: Row;
  onChange: (data: Row) => void;
  busy: (n: number) => void;
  locked?: string[];
}) {
  const { catalog } = useStore();
  return (
    <div className="formgrid">
      {unitFields.map((k) => (
        <Field key={k} title={k}>
          {catalog.options[k] ? (
            <Choose
              disabled={locked.includes(k)}
              options={catalog.options[k]}
              value={d[k]}
              onChange={(v) => onChange({ ...d, [k]: v })}
            />
          ) : (
            <input
              disabled={locked.includes(k)}
              type={numeric.includes(k) ? "number" : "text"}
              min={0}
              max={k === "battery" ? 100 : undefined}
              inputMode={k.startsWith("imei") ? "numeric" : undefined}
              pattern={k.startsWith("imei") ? "[0-9]{15}" : undefined}
              placeholder={k.startsWith("imei") ? "15 digit" : ""}
              name={k}
              required={!["imei2", "serial", "accessories", "note"].includes(k)}
              value={d[k] ?? ""}
              onChange={(e) =>
                onChange({
                  ...d,
                  [k]: numeric.includes(k)
                    ? e.target.value === ""
                      ? undefined
                      : e.target.valueAsNumber
                    : e.target.value ||
                      (["imei2", "serial"].includes(k) ? null : ""),
                })
              }
            />
          )}
        </Field>
      ))}
      <Field title="photo" full>
        <Photo
          value={d.photo}
          busy={busy}
          change={(photo) => onChange({ ...d, photo })}
        />
      </Field>
    </div>
  );
}
export function Repeater({
  items,
  change,
  busy,
  fail,
}: {
  items: Row[];
  change: (x: Row[]) => void;
  busy: (n: number) => void;
  fail: (e: string) => void;
}) {
  const { catalog } = useStore(),
    ref = useRef<HTMLInputElement>(null),
    [index, select] = useState(0);
  const d = items[index] || {};
  async function read(file: File) {
    busy(1);
    try {
      if (file.size > 1e6) throw Error("Maksimal 1 MB.");
      const csv = await import("papaparse");
      const parsed = csv.parse<Row>(await file.text(), {
        header: true,
        skipEmptyLines: "greedy",
      });
      if (
        parsed.errors.length ||
        !parsed.data.length ||
        parsed.data.length > 50
      )
        throw Error("Periksa format CSV, 1–50 unit per transaksi.");
      const seen = new Set<string>();
      const data = parsed.data.map((item, i) => {
        const row: Row = {};
        for (const k of unitFields) {
          const v = item[k]?.trim();
          const opt = catalog.options[k]?.find(
            (o: Row) =>
              o.status === "Active" &&
              [o.name.toLowerCase(), o.id.toLowerCase()].includes(
                v?.toLowerCase(),
              ),
          );
          if (
            (!v && !["serial", "imei2", "note", "accessories"].includes(k)) ||
            (catalog.options[k] && !opt) ||
            (numeric.includes(k) && !/^\d+$/.test(v)) ||
            (v && k.startsWith("imei") && (!/^\d{15}$/.test(v) || seen.has(v)))
          )
            throw Error("Baris " + (i + 2) + " · periksa " + labels[k]);
          if (v && k.startsWith("imei")) seen.add(v);
          row[k] =
            opt?.id ??
            (numeric.includes(k)
              ? Number(v)
              : v || (["serial", "imei2"].includes(k) ? null : ""));
        }
        return row;
      });
      if (
        items.some((x) => x.imei || x.photo) &&
        !confirm("Ganti daftar input ini dengan isi CSV?")
      )
        return;
      change(data);
      select(0);
      fail("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      busy(-1);
    }
  }
  return (
    <div className="stack">
      <div className="row tools">
        <h3>Unit ({items.length})</h3>
        <div className="tools">
          <a
            className="link"
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent("\ufeff" + unitFields.join(",") + "\n")
            }
            download="template-unit.csv"
          >
            <Download />
            Template
          </a>
          <Button size="sm" onClick={() => ref.current?.click()}>
            <FileUp />
            Impor CSV
          </Button>
          <input
            hidden
            type="file"
            accept=".csv"
            ref={ref}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) read(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      <small>
        Gunakan nama master persis seperti di toko. Simpan IMEI sebagai teks.
      </small>
      <div className="tools">
        {items.map((v, i) => (
          <Button
            size="sm"
            key={i}
            variant={i === index ? "primary" : "outline"}
            onClick={() => select(i)}
          >
            #{i + 1} {v.imei?.slice(-4)}
          </Button>
        ))}
        <Button
          size="sm"
          disabled={items.length >= 50}
          onClick={() => {
            change([
              ...items,
              { ...d, imei: "", imei2: null, serial: null, photo: undefined },
            ]);
            select(items.length);
          }}
        >
          <Plus />
          Unit
        </Button>
        {items.length > 1 && (
          <Button
            aria-label="Buang baris"
            size="icon"
            onClick={() => {
              change(items.filter((_, i) => i !== index));
              select(0);
            }}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      <UnitFields
        d={d}
        key={index}
        onChange={(v) => change(items.map((x, i) => (i === index ? v : x)))}
        busy={busy}
      />
    </div>
  );
}
