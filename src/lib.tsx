import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Dialog, Popover } from "radix-ui";
import { Button } from "./components/ui/button";
export { Button };
import {
  Check,
  ChevronDown,
  Search,
  ScanBarcode,
  X,
  Inbox,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";
import { type Row, rupiah, masters, shortIMEI } from "../shared/meta";
import {
  labels,
  statuses,
  actions,
  monetary,
  periods,
  period,
} from "../shared/reports";
export type { Row };
type Store = {
  catalog: Row;
  revision: number;
  go: (page: string, params?: Row) => void;
  open: (type: string, row?: Row) => void;
  close: () => void;
  refresh: () => Promise<void>;
  notify: (text: string) => void;
  can: (p: string) => boolean;
};
export const StoreContext = createContext<Store>(null!);
export const useStore = () => useContext(StoreContext);
export function query(p: Row = {}) {
  return new URLSearchParams(
    Object.entries(p).filter(
      ([, v]) => v !== undefined && v !== "" && v !== false && v !== null,
    ),
  ).toString();
}
export async function api(path: string, data?: Row, key?: string) {
  let res;
  try {
    res = await fetch("/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        "X-iStore": "1",
        ...(data ? { "Content-Type": "application/json" } : {}),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
  } catch {
    throw Error("Koneksi terputus. Periksa jaringan dan coba lagi.");
  }
  if (res.status === 401 && !["session", "login"].includes(path))
    window.dispatchEvent(new Event("expired"));
  const result: any = await res.json().catch(() => null);
  if (!res.ok || !result)
    throw Error(result?.error || "Layanan sedang tidak tersedia.");
  return result;
}
export const run = (action: string, p: Row, key: string) =>
  api("command", { ...p, action }, key);
export function useRemote<T = Row>(path: string) {
  const [data, set] = useState<T>(),
    [error, fail] = useState(""),
    [attempt, retry] = useState(0);
  const { revision } = useStore();
  useEffect(() => {
    let active = true;
    fail("");
    set(undefined);
    if (path)
      api(path)
        .then((x) => {
          if (active) set(x);
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    return () => {
      active = false;
    };
  }, [path, revision, attempt]);
  return { data, error, retry: () => retry((a) => a + 1) };
}
export function useDebounce<T>(value: T) {
  const [v, set] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => set(value), 260);
    return () => clearTimeout(t);
  }, [value]);
  return v;
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
  className = "",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className={"dialog " + (wide ? "wide" : "") + " " + className}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <div className="dialogHead">
            <Dialog.Title>{title}</Dialog.Title>
            <Button
              aria-label="Tutup"
              size="icon"
              variant="ghost"
              onClick={onClose}
            >
              <X />
            </Button>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Empty({ text = "Belum ada data" }: { text?: string }) {
  return (
    <div className="empty">
      <Inbox />
      {text}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading shimmer" role="status">
      <LoaderCircle className="animate-spin" /> Memuat data…
    </div>
  );
}
export function Failure({
  error,
  retry,
}: {
  error: string;
  retry?: () => void;
}) {
  return (
    <div className="error">
      <AlertCircle />
      {error}
      {retry && (
        <Button size="sm" onClick={retry}>
          Coba lagi
        </Button>
      )}
    </div>
  );
}
export const asDate = (d: string) =>
  d
    ? new Date(d + "T00:00:00+07:00").toLocaleDateString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
export function format(c: Row, k: string, v: any): string {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v))
    return v
      .map((x) =>
        typeof x === "string"
          ? x
          : [
              x.label || c.names[x.model],
              shortIMEI(x.imei),
              rupiah(x.price ?? x.cost),
              x.returned ? "Retur" : "",
            ]
              .filter(Boolean)
              .join(" · "),
      )
      .join("; ");
  if (typeof v === "object") return JSON.stringify(v);
  if (k === "imei" || k === "imei2") return shortIMEI(v);
  if (k === "tradeModel") return c.names[v] || v;
  if (k === "direction") return v === "Customer" ? "Pelanggan" : "Supplier";
  if (monetary.includes(k)) return rupiah(v);
  if (k === "action") return actions[v] || String(v);
  if (["status", "target", "previous"].includes(k))
    return statuses[v] || String(v);
  if (
    [
      "date",
      "due",
      "settles",
      "end",
      "until",
      "lastDate",
      "cancelDate",
    ].includes(k)
  )
    return asDate(v);
  if (k === "battery") return v + "%";
  if (typeof v === "boolean") return v ? "Ya" : "Tidak";
  if (
    Object.hasOwn(masters, k) ||
    ["from", "destination", "createdBy", "reviewer"].includes(k)
  )
    return c.names[v] || String(v);
  return String(v);
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value.replaceAll(" ", "")}>
      {statuses[value] || value}
    </span>
  );
}
export type Choice = string | { id: string; name: string; status?: string };
export function Choose({
  options,
  value,
  onChange,
  placeholder = "Pilih",
  clear = false,
  disabled = false,
}: {
  options: Choice[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  clear?: boolean;
  disabled?: boolean;
}) {
  const { catalog, can, refresh } = useStore();
  const kind = Object.keys(masters).find((k) => catalog.options[k] === options);
  const create =
    kind && can("manage") && !["condition", "method"].includes(kind);
  const [adding, add] = useState(false),
    [problem, fail] = useState("");
  async function addOption() {
    if (!q.trim() || !kind || adding) return;
    add(true);
    fail("");
    try {
      const result = await run(
        "master",
        { kind, name: q.trim() },
        crypto.randomUUID(),
      );
      await refresh();
      pick(result.id);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      add(false);
    }
  }
  const [open, toggle] = useState(false),
    [q, search] = useState("");
  const list = options.map((v) =>
    typeof v === "string" ? { id: v, name: statuses[v] || v } : v,
  );
  const matches = list.filter(
    (o) =>
      o.status !== "Inactive" && o.name.toLowerCase().includes(q.toLowerCase()),
  );
  function pick(id: string) {
    onChange(id);
    toggle(false);
    search("");
    fail("");
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(v) => {
        toggle(v);
        fail("");
        search("");
      }}
      modal
    >
      <Popover.Trigger
        disabled={disabled}
        type="button"
        aria-label={placeholder}
        className={"control choose " + (!value ? "unset" : "")}
      >
        <span>{list.find((v) => v.id === value)?.name || placeholder}</span>
        <ChevronDown />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          onCloseAutoFocus={(e) => {
            const focused = document.activeElement;
            if (focused instanceof HTMLInputElement && !focused.closest(".pop"))
              e.preventDefault();
          }}
          align="start"
          sideOffset={4}
          collisionPadding={12}
          className="pop"
        >
          {(list.length > 5 || create) && (
            <input
              placeholder={create ? "Cari atau tambah…" : "Cari pilihan…"}
              value={q}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (matches[0]) pick(matches[0].id);
                  else if (create) void addOption();
                }
              }}
            />
          )}
          {clear && (
            <button type="button" onClick={() => pick("")}>
              {placeholder}
            </button>
          )}
          {matches.map((o) => (
            <button
              key={o.id}
              data-current={o.id === value}
              type="button"
              onClick={() => pick(o.id)}
            >
              {o.name}
              {o.id === value && <Check />}
            </button>
          ))}
          {create &&
          q.trim() &&
          !matches.some(
            (o) => o.name.toLowerCase() === q.trim().toLowerCase(),
          ) ? (
            <button
              className="quickAdd"
              type="button"
              onClick={addOption}
              disabled={adding}
            >
              + Tambah “{q.trim()}”
            </button>
          ) : (
            !matches.length && (
              <small>
                {create
                  ? "Ketik nama untuk menambah pilihan."
                  : "Tidak ada pilihan aktif."}
              </small>
            )
          )}
          {problem && <small role="alert">{problem}</small>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
export function Field({
  title,
  children,
  full = false,
  required = false,
}: {
  title: string;
  children: ReactNode;
  full?: boolean;
  required?: boolean;
}) {
  return (
    <div
      className={
        "field " + (full ? "full " : "") + (required ? "isRequired" : "")
      }
    >
      <span>{labels[title] || title}</span>
      {children}
    </div>
  );
}
export function Range({
  value,
  change,
}: {
  value: Row;
  change: (v: Row) => void;
}) {
  return (
    <div className="range">
      <Choose
        options={periods}
        value={value.period || periods[0]}
        onChange={(v) => {
          const [from, to] = period(periods.indexOf(v));
          change({ period: v, from, to });
        }}
      />
      {value.period === "Kustom" &&
        ["from", "to"].map((k) => (
          <input
            key={k}
            aria-label={k === "from" ? "Tanggal awal" : "Tanggal akhir"}
            type="date"
            value={value[k] || ""}
            onChange={(e) => change({ [k]: e.target.value })}
          />
        ))}
    </div>
  );
}
export function SearchBox({
  value,
  change,
  placeholder = "Cari data…",
  scan = true,
}: {
  value: string;
  change: (s: string) => void;
  placeholder?: string;
  scan?: boolean;
}) {
  const { notify } = useStore();
  async function read(file: File) {
    try {
      const img = await createImageBitmap(file);
      const list = await new (window as any).BarcodeDetector().detect(img);
      img.close();
      if (!list.length) throw Error();
      change(list[0].rawValue);
    } catch {
      notify("Barcode tidak terbaca. Masukkan IMEI secara manual.");
    }
  }
  return (
    <div className="search">
      <Search />
      <input
        type="search"
        placeholder={placeholder}
        value={value || ""}
        onChange={(e) => change(e.target.value)}
      />
      {scan && "BarcodeDetector" in window && (
        <label title="Pindai barcode">
          <ScanBarcode />
          <input
            hidden
            type="file"
            capture="environment"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) read(f);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}
export function Photo({
  value,
  change,
  busy,
}: {
  value?: string;
  change: (k: string) => void;
  busy: (n: number) => void;
}) {
  const { notify } = useStore();
  async function upload(file: File) {
    busy(1);
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 15000000)
        throw Error("Gunakan JPEG, PNG, atau WebP maksimal 15 MB.");
      const img = await createImageBitmap(file),
        canvas = document.createElement("canvas"),
        scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      img.close();
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(Error("Foto tidak terbaca."))),
          "image/jpeg",
          0.84,
        ),
      );
      const r = await fetch("/api/photos", {
        method: "POST",
        headers: { "X-iStore": "1" },
        body: blob,
      });
      const data = (await r.json()) as Row;
      if (!r.ok) throw Error(data.error);
      change(data.key);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      busy(-1);
    }
  }
  return (
    <div className="flex gap-3 items-center">
      {value && <img className="thumb" src={"/api/photos/" + value} />}
      <input
        accept="image/png,image/webp,image/jpeg"
        type="file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
        }}
      />
    </div>
  );
}

export function MoneyInput({
  value,
  change,
  name,
  disabled,
  required = false,
}: {
  value?: number;
  change: (value: number | undefined) => void;
  name: string;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <input
      name={name}
      inputMode="numeric"
      placeholder="Rp 0"
      required={required}
      disabled={disabled}
      value={value == null ? "" : "Rp " + value.toLocaleString("id-ID")}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const el = e.target,
          digits = el.value.replace(/\D/g, "").slice(0, 14),
          right = el.value
            .slice(el.selectionStart ?? el.value.length)
            .replace(/\D/g, "").length;
        el.setCustomValidity(
          Number(digits) > 100000000000
            ? "Nominal maksimal Rp100.000.000.000."
            : "",
        );
        change(digits ? Number(digits) : undefined);
        requestAnimationFrame(() => {
          if (document.activeElement !== el) return;
          let i = el.value.length,
            n = right;
          while (i > 0 && n > 0) {
            if (/\d/.test(el.value[--i])) n--;
          }
          el.setSelectionRange(i, i);
        });
      }}
    />
  );
}
export function readDraft(key: string) {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) || "null");
    if (d && Date.now() - d.saved < 86400000) return d.data;
  } catch {}
}
export function useDraft(
  key: string,
  data: Row,
  active: boolean,
  clearEmpty = false,
) {
  const [status, set] = useState("");
  useEffect(() => {
    if (!active) {
      if (clearEmpty) {
        sessionStorage.removeItem(key);
        set("");
      }
      return;
    }
    try {
      sessionStorage.setItem(key, JSON.stringify({ data, saved: Date.now() }));
      set("Draf tersimpan di tab ini");
    } catch {
      set("Draf tidak bisa disimpan");
    }
  }, [key, data, active, clearEmpty]);
  return status;
}
