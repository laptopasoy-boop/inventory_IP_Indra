import { useState } from "react";
import { type Row, rupiah, shortIMEI } from "../shared/meta";
import { MoneyInput, Choose, Field, Button, Photo, useStore } from "./lib";
import { Copy, Plus, Trash2, Smartphone } from "lucide-react";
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
  const baseCost = d.baseCost ?? d.cost ?? 0;
  const extraCost = d.extraCost ?? 0;
  const totalCost = (Number(baseCost) || 0) + (Number(extraCost) || 0);
  const setCostPart = (patch: Row) => {
    const nextBase = Number(patch.baseCost ?? baseCost) || 0;
    const nextExtra = Number(patch.extraCost ?? extraCost) || 0;
    const nextTotal = nextBase + nextExtra;
    onChange({
      ...d,
      ...patch,
      baseCost: nextBase,
      extraCost: nextExtra,
      cost: nextTotal,
      recommended: nextTotal,
    });
  };
  const choice = (k: string, title: string, required = false) => (
    <Field title={title} required={required}>
      <Choose
        options={catalog.options[k]}
        value={d[k]}
        placeholder="— Pilih —"
        clear={!required}
        disabled={locked.includes(k)}
        onChange={(v) => set(k, v || null)}
      />
    </Field>
  );
  return (
    <div className="unitGrid">
      {choice("model", "Model", true)}
      {choice("color", "Warna", true)}
      <Field title="Status unit">
        <Choose
          options={["Transit", "Maintenance", "Available"]}
          value={d.stage || (dated ? "Available" : "Transit")}
          onChange={(v) => set("stage", v)}
        />
      </Field>
      <Field title="IMEI 1 · 4 digit terakhir">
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
      <Field title="IMEI 2 · 4 digit terakhir">
        <input
          name="imei2"
          placeholder="0000 (opsional)"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          disabled={locked.includes("imei")}
          value={shortIMEI(d.imei2)}
          onChange={(e) =>
            set("imei2", e.target.value.replace(/\D/g, "").slice(0, 4) || null)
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
      <Field title="baseCost">
        <MoneyInput
          name="baseCost"
          disabled={locked.includes("cost")}
          value={baseCost || undefined}
          change={(v) => setCostPart({ baseCost: v })}
        />
      </Field>
      <Field title="extraCost">
        <MoneyInput
          name="extraCost"
          disabled={locked.includes("cost")}
          value={extraCost || undefined}
          change={(v) => setCostPart({ extraCost: v })}
        />
      </Field>
      <Field title="extraCostNote" full>
        <input
          name="extraCostNote"
          placeholder="Contoh: ongkir, ganti baterai, servis, dus/aksesoris…"
          value={d.extraCostNote || ""}
          onChange={(e) => set("extraCostNote", e.target.value)}
        />
      </Field>
      <div className="full totalCostBar">
        <span>
          Total Modal &amp; Harga Katalog{" "}
          <small>
            (Otomatis: Modal awal {rupiah(baseCost)} + Biaya tak terduga{" "}
            {rupiah(extraCost)})
          </small>
        </span>
        <strong>{rupiah(totalCost)}</strong>
      </div>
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
  const [batch, write] = useState("");
  const codes = batch
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  const source = items.at(-1)!;
  const limit = 50 - items.length;
  const valid =
    codes.length > 0 &&
    codes.length <= limit &&
    codes.every((x) => /^\d{4}$/.test(x));
  return (
    <div className="stack">
      {items.map((d, i) => (
        <section className="unitBlock" key={i}>
          <div className="row">
            <h3>
              <Smartphone /> Unit {String(i + 1).padStart(2, "0")}
            </h3>
            <Button
              size="sm"
              disabled={items.length >= 50}
              onClick={() =>
                change([
                  ...items,
                  { ...d, imei: null, serial: null, photo: undefined },
                ])
              }
            >
              <Copy /> Duplikat
            </Button>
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
      {limit > 0 && (
        <details className="extraFields">
          <summary>Tambah banyak unit serupa</summary>
          <div className="stack">
            <small>
              Salin data unit terakhir tanpa foto dan nomor seri. Masukkan 4
              digit IMEI per baris, maksimal {limit} unit tambahan.
            </small>
            <textarea
              aria-label="Daftar IMEI tambahan"
              rows={3}
              value={batch}
              placeholder={"1234\n5678"}
              onChange={(e) => write(e.target.value)}
            />
            {codes.length > 0 && !valid && (
              <small role="alert">
                Periksa jumlah unit dan 4 digit tiap IMEI.
              </small>
            )}
            <Button
              disabled={!valid || !source.model || !source.color}
              onClick={() => {
                change([
                  ...items,
                  ...codes.map((imei) => ({
                    ...source,
                    imei,
                    serial: null,
                    photo: undefined,
                  })),
                ]);
                write("");
              }}
            >
              Tambah {codes.length} unit serupa
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
