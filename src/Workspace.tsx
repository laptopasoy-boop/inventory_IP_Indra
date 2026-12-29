import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import {
  LayoutDashboard,
  Smartphone,
  ShoppingCart,
  Files,
  PackagePlus,
  PackageMinus,
  History,
  Undo2,
  Landmark,
  Database,
  Settings,
  PanelLeft,
  Search,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Repeat2,
  ChevronRight,
  ArrowUpRight,
  Plus,
  RefreshCw,
  ChartNoAxesCombined,
} from "lucide-react";
import { motion } from "motion/react";
import { shortIMEI, type Row } from "../shared/meta";
import { reportNames, reports } from "../shared/reports";
import {
  api,
  Button,
  Failure,
  Loading,
  Modal,
  query,
  StoreContext,
  useStore,
  useRemote,
  useDebounce,
} from "./lib";
import Dashboard from "./Dashboard";
import Records from "./Records";
const Editor = lazy(() => import("./Editor"));
const Checkout = lazy(() => import("./Checkout"));
const groups: [string, [string, string, ComponentType][]][] = [
  [
    "Workspace",
    [
      ["dashboard", "Dashboard", LayoutDashboard],
      ["units", "Inventory", Smartphone],

      ["pos", "Point of Sale", ShoppingCart],
      ["reports", "Pusat Laporan", Files],
    ],
  ],
  [
    "Operasional",
    [
      ["incoming", "Barang Masuk", PackagePlus],
      ["outgoing", "Barang Keluar", PackageMinus],
      ["account", "Rekening & Kas", Landmark],
      ["returns", "Retur", Undo2],

      ["warranties", "Garansi", ShieldCheck],
      ["trades", "Tukar Tambah", Repeat2],
    ],
  ],
  [
    "Manajemen",
    [
      ["master", "Master Data", Database],

      ["history", "Riwayat", History],
      ["settings", "Pengaturan", Settings],
    ],
  ],
];
const links = groups.flatMap((x) => x[1]);
function route() {
  const [page, params] = location.hash.slice(1).split("?");
  return {
    page: page || "dashboard",
    f: Object.fromEntries(new URLSearchParams(params)),
  };
}
function GlobalSearch() {
  const { go } = useStore(),
    [q, set] = useState(""),
    [visible, show] = useState(false);
  const term = useDebounce(q.trim());
  const { data, error } = useRemote(
    term && visible ? "search?" + query({ q: term }) : "",
  );
  function choose(kind: string, value: string) {
    go(kind, { q: value });
    set("");
    show(false);
  }
  return (
    <form
      className="search global"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        choose("units", q);
      }}
    >
      <Search />
      <input
        id="global"
        maxLength={100}
        placeholder="Cari IMEI, invoice, pelanggan…"
        type="search"
        value={q}
        onFocus={() => show(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.blur();
        }}
        onChange={(e) => {
          set(e.target.value);
          show(true);
        }}
      />
      <kbd>/</kbd>
      {visible && q.trim() && (
        <div className="results panel">
          {error ? (
            <small>{error}</small>
          ) : !data ? (
            <small>Mencari…</small>
          ) : !data.matches.length ? (
            <small>Tidak ada hasil.</small>
          ) : (
            data.matches.map((r: Row) => (
              <button
                key={r.id}
                type="button"
                onClick={() => choose(r.kind, r.id)}
              >
                <span>{r.name}</span>
                <small>
                  {reportNames[r.kind]} · {shortIMEI(r.imei)} {r.id}
                </small>
              </button>
            ))
          )}
        </div>
      )}
    </form>
  );
}
function Sessions() {
  const { data, retry, error } = useRemote("sessions"),
    { notify } = useStore();
  return (
    <>
      <p>
        {data?.n || 1} sesi aktif. Perubahan peran atau kata sandi mengakhiri
        seluruh sesi akun terkait.
      </p>
      {error && <Failure error={error} retry={retry} />}
      <Button
        disabled={!data || data.n < 2}
        onClick={async () => {
          if (!confirm("Keluar dari semua perangkat lain?")) return;
          try {
            await api("sessions/revoke", {});
            retry();
            notify("Sesi lain telah diakhiri.");
          } catch (e) {
            notify((e as Error).message);
          }
        }}
      >
        Keluar di perangkat lain
      </Button>
    </>
  );
}
function ReportDirectory() {
  const { go } = useStore(),
    [q, set] = useState("");
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Pusat Laporan</h1>
          <p>Pratinjau, filter, dan unduh data toko.</p>
        </div>
        <div className="search">
          <Search />
          <input
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Cari laporan…"
          />
        </div>
      </div>
      <div className="directory">
        {Object.entries(reports)
          .filter(([, v]) => v.toLowerCase().includes(q.toLowerCase()))
          .map(([k, v], i) => (
            <button
              className="panel row"
              key={k}
              onClick={() => go("reports", { kind: k })}
            >
              <span className={"reportIcon tint" + (i % 4)}>
                <ChartNoAxesCombined />
              </span>
              {v}
              <ArrowUpRight />
            </button>
          ))}
      </div>
    </>
  );
}
export default function Workspace({
  initial,
  exit,
}: {
  initial: Row;
  exit: () => void;
}) {
  const [catalog, setCatalog] = useState(initial),
    [revision, change] = useState(0),
    [small, collapse] = useState(false),
    [drawer, toggle] = useState(false),
    [message, notify] = useState(""),
    [modal, show] = useState<Row>(),
    [{ page, f }, navigate] = useState(route),
    [syncing, sync] = useState(false);
  const u = catalog.user;
  const can = (p: string) => u.role === "admin" || u.permissions.includes(p);
  const allowed = (k: string) =>
    !(
      (["users", "audit", "settings"].includes(k) && !can("manage")) ||
      (k === "account" && !can("finance")) ||
      (k === "reports" && !can("reports")) ||
      (k === "pos" && !can("operations"))
    );
  const go = (k: string, p: Row = {}) => {
    location.hash = k + (query(p) ? "?" + query(p) : "");
    toggle(false);
    show(undefined);
  };
  const close = () => show(undefined),
    open = (type: string, row: Row = {}) => show({ type, row });
  async function refresh() {
    sync(true);
    try {
      setCatalog(await api("catalog"));
    } catch (e) {
      notify((e as Error).message);
    } finally {
      change((v) => v + 1);
      sync(false);
    }
  }
  useEffect(() => {
    const nav = () => {
      navigate(route());
      close();
      window.scrollTo(0, 0);
    };
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !/INPUT|SELECT|TEXTAREA/.test((e.target as Element)?.tagName)
      ) {
        e.preventDefault();
        document.getElementById("global")?.focus();
      }
      if (e.key === "Escape") toggle(false);
    };
    window.addEventListener("hashchange", nav);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("hashchange", nav);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => notify(""), 4200);
    return () => clearTimeout(t);
  }, [message]);
  catalog.names ??= Object.fromEntries(
    (Object.values(catalog.options).flat() as Row[]).map((o) => [o.id, o.name]),
  );
  const title = links.find((x) => x[0] === page)?.[1] || reportNames[page],
    report = page === "reports",
    kind = report ? f.kind : page === "master" ? f.kind || "model" : page;
  let content;
  if (!allowed(page) || !title)
    content = <Failure error="Halaman tidak tersedia." />;
  else if (page === "dashboard" || page === "overview")
    content = <Dashboard overview={page === "overview"} />;
  else if (page === "pos") content = <Checkout />;
  else if (report && !kind) content = <ReportDirectory />;
  else if (page === "settings")
    content = (
      <>
        <div className="pageHead">
          <h1>Pengaturan</h1>
        </div>
        <section className="panel padded stack">
          <h2>Identitas toko</h2>
          <b>{catalog.shop.name}</b>
          <p>
            {catalog.shop.address} {catalog.shop.phone}
          </p>
          <Button onClick={() => open("settings", catalog.shop)}>
            Edit identitas toko
          </Button>
          <hr />
          <h2>Sesi pengguna</h2>
          <Sessions />
          <div className="tools">
            <Button onClick={() => go("users")}>Kelola pengguna</Button>
            <Button onClick={() => go("audit")}>Audit aktivitas</Button>
          </div>
        </section>
      </>
    );
  else
    content = (
      <Records
        key={location.hash}
        kind={kind}
        params={f}
        report={report}
        master={page === "master"}
      />
    );
  return (
    <StoreContext.Provider
      value={{ catalog, revision, refresh, can, go, open, close, notify }}
    >
      <div
        className={
          "shell " + (small ? "mini " : "") + (drawer ? "expanded" : "")
        }
      >
        {drawer && (
          <button
            className="shade"
            onClick={() => toggle(false)}
            aria-label="Tutup navigasi"
          />
        )}
        <aside>
          <div className="brand">
            <img src="/mark.svg" />
            <span>iStore</span>
            <button className="mobile" onClick={() => toggle(false)}>
              <X />
            </button>
          </div>
          <nav>
            {groups.map(([heading, items]) => (
              <section key={heading}>
                <h4>{heading}</h4>
                {items
                  .filter(([k]) => allowed(k))
                  .map(([k, label, Icon]) => (
                    <button
                      key={k}
                      aria-label={label}
                      title={label}
                      onClick={() => go(k)}
                      className={
                        page === k ||
                        (k === "units" &&
                          [
                            "overview",
                            "counts",
                            "lines",
                            "adjustments",
                            "transfers",
                          ].includes(page)) ||
                        (k === "account" &&
                          ["method", "payments"].includes(page)) ||
                        (k === "outgoing" && page === "sales") ||
                        (k === "settings" && ["audit", "users"].includes(page))
                          ? "active"
                          : ""
                      }
                    >
                      <Icon />
                      <span>{label}</span>
                    </button>
                  ))}
              </section>
            ))}
          </nav>
          <div className="profile">
            <div className="avatar">{u.name.slice(0, 2).toUpperCase()}</div>
            <div>
              <strong>{u.name}</strong>
              <small>{u.role === "admin" ? "Administrator" : "Staff"}</small>
            </div>
            <button
              aria-label="Keluar"
              title="Keluar"
              onClick={() => {
                toggle(false);
                open("logout");
              }}
            >
              <LogOut />
            </button>
          </div>
        </aside>
        <div className="body">
          <header>
            <button
              className="desktop"
              aria-label="Ciutkan sidebar"
              onClick={() => collapse(!small)}
            >
              <PanelLeft />
            </button>
            <button
              className="mobile"
              aria-label="Menu"
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <div className="crumb">
              <span>{catalog.shop.name}</span>
              <ChevronRight />
              {title}
            </div>
            <GlobalSearch />
            <Button
              size="icon"
              variant="ghost"
              title="Perbarui data"
              aria-label="Perbarui data"
              onClick={refresh}
              disabled={syncing}
            >
              <RefreshCw className={syncing ? "animate-spin" : ""} />
            </Button>
            {can("operations") && (
              <Button
                className="sell"
                variant="primary"
                size="sm"
                aria-label="Penjualan baru"
                onClick={() => go("pos")}
              >
                <Plus />
                <span>Penjualan baru</span>
              </Button>
            )}
          </header>
          <motion.main
            key={location.hash}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
          >
            <Suspense fallback={<Loading />}>{content}</Suspense>
          </motion.main>
        </div>
        {modal &&
          (modal.type === "logout" ? (
            <Modal title="Keluar dari iStore?" onClose={close}>
              <div className="padded stack">
                <p>Sesi di perangkat ini akan diakhiri.</p>
                <div className="end">
                  <Button onClick={close}>Batal</Button>
                  <Button
                    variant="danger"
                    onClick={async () => {
                      try {
                        await api("logout", {});
                        exit();
                      } catch (e) {
                        notify((e as Error).message);
                      }
                    }}
                  >
                    Keluar
                  </Button>
                </div>
              </div>
            </Modal>
          ) : (
            <Suspense fallback={<div className="toast">Memuat…</div>}>
              <Editor
                key={modal.type + modal.row.id}
                action={modal.type}
                row={modal.row}
              />
            </Suspense>
          ))}
        {message && (
          <div role="status" className="toast">
            {message}
            <button onClick={() => notify("")}>
              <X />
            </button>
          </div>
        )}
      </div>
    </StoreContext.Provider>
  );
}
