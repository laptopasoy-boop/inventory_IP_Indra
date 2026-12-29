import { type Row, shortIMEI } from "../shared/meta";
import { Choose, Field, Button, Photo, useStore } from "./lib";
import { Plus, Trash2, Smartphone } from "lucide-react";
export function UnitFields({
  d,
  onChange,
  busy,
  locked = [],
  dated = true,
}: {
  d: Row;
  onChange: (r: Row) => void;
  busy: (n: number) => void;
  locked?: string[];
  dated?: boolean;
}) {
  const { catalog } = useStore();
  const set = (k: string, v: unknown) => onChange({ ...d, [k]: v });
  const choice = (k: string, title: string, required = false) => (
    <Field title={title}>
      <Choose
        options={catalog.options[k]}
        value={d[k]}
        placeholder={"Pilih " + title.toLowerCase().replace(" *", "")}
        clear={!required}
        disabled={locked.includes(k)}
        onChange={(v) => set(k, v || null)}
      />
    </Field>
  );
  const amount = (k: string) => (
    <Field title={k}>
      <input
        type="number"
        min={0}
        name={k}
        disabled={locked.includes(k)}
        value={d[k] ?? ""}
        placeholder="Rp 0"
        onChange={(e) => set(k, e.target.valueAsNumber || 0)}
      />
    </Field>
  );
  return (
    <div className="unitGrid">
      {choice("model", "Model *", true)}
      {choice("color", "Warna *", true)}
      <Field title="Status unit">
        <Choose
          options={["Transit", "Maintenance", "Available"]}
          value={d.stage || (dated ? "Available" : "Transit")}
          onChange={(v) => set("stage", v)}
        />
      </Field>
      <Field title="IMEI · 4 digit terakhir">
        <input
          name="imei"
          placeholder="0000"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          disabled={locked.includes("imei")}
          value={shortIMEI(d.imei)}
          onChange={(e) =>
            set("imei", e.target.value.replace(/\D/g, "").slice(0, 4) || null)
          }
        />
      </Field>
      {choice("capacity", "Kapasitas")}
      {choice("condition", "Kondisi")}
      <Field title="battery">
        <input
          name="battery"
          type="number"
          placeholder="0–100"
          min={0}
          max={100}
          value={d.battery ?? ""}
          onChange={(e) =>
            set(
              "battery",
              e.target.value === ""
                ? null
                : Math.min(
                    100,
                    Math.max(0, Math.trunc(e.target.valueAsNumber)),
                  ),
            )
          }
        />
      </Field>
      {amount("cost")}
      {amount("recommended")}
      <details className="full extraFields">
        <summary>Lokasi, jenis, nomor seri & foto</summary>
        <div className="unitGrid">
          {choice("location", "Lokasi")}
          {choice("type", "Jenis iPhone")}
          <Field title="serial">
            <input
              name="serial"
              value={d.serial || ""}
              onChange={(e) => set("serial", e.target.value || null)}
            />
          </Field>
          <Field title="Foto unit" full>
            <Photo
              busy={busy}
              value={d.photo}
              change={(v) => set("photo", v)}
            />
          </Field>
        </div>
      </details>
    </div>
  );
}
export function Repeater({
  items,
  change,
  busy,
  dated,
}: {
  items: Row[];
  change: (items: Row[]) => void;
  busy: (n: number) => void;
  dated: boolean;
}) {
  return (
    <div className="stack">
      {items.map((d, i) => (
        <section className="unitBlock" key={i}>
          <div className="row">
            <h3>
              <Smartphone /> Unit {String(i + 1).padStart(2, "0")}
            </h3>
            {items.length > 1 ? (
              <Button
                aria-label="Hapus unit"
                size="icon"
                variant="ghost"
                onClick={() => change(items.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            ) : (
              <small>* Wajib diisi</small>
            )}
          </div>
          <UnitFields
            dated={dated}
            d={d}
            busy={busy}
            onChange={(r) => change(items.map((v, j) => (i === j ? r : v)))}
          />
        </section>
      ))}
      <Button
        onClick={() => change([...items, {}])}
        disabled={items.length >= 50}
      >
        <Plus /> Tambah unit
      </Button>
    </div>
  );
}
