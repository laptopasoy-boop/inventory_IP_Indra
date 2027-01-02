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
  RefreshCw,
  ChartNoAxesCombined,
  FileDown,
  Scale,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { shortIMEI, type Row } from "../shared/meta";
import { period, periods, reportNames, reports } from "../shared/reports";
import {
  api,
  Button,
  Failure,
  Loading,
  Modal,
  Range,
  query,
  StoreContext,
  useStore,
  useRemote,
  useDebounce,
} from "./lib";
import "./interactions.css";
import { Shortcuts, BottomNav } from "./Tools";
import Dashboard from "./Dashboard";
import Records from "./Records";
const Editor = lazy(() => import("./Editor"));
const Checkout = lazy(() => import("./Checkout"));
const Financial = lazy(() => import("./Financial"));
const groups: [string, [string, string, ComponentType][]][] = [
  [
    "Workspace",
    [
      ["dashboard", "Dashboard", LayoutDashboard],
      ["units", "Stok Unit", Smartphone],

      ["pos", "Kasir (POS)", ShoppingCart],
      ["financial", "Laporan Keuangan", Scale],
      ["reports", "Pusat Laporan", Files],
    ],
  ],
  [
    "Operasional",
    [
      ["incoming", "Barang Masuk", PackagePlus],
      ["outgoing", "Barang Keluar", PackageMinus],
      ["account", "Kas & Rekening", Landmark],
      ["returns", "Pengembalian", Undo2],

      ["warranties", "Garansi", ShieldCheck],
      ["trades", "Tukar Tambah", Repeat2],
    ],
  ],
  [
    "Manajemen",
    [
      ["master", "Daftar Pilihan", Database],

      ["history", "Catatan Aktivitas", History],
      ["settings", "Pengaturan", Settings],
    ],
  ],
];
const links = groups.flatMap((x) => x[1]);
function route() {
  const [page, params] = location.hash.slice(1).split("?");
  return {
    page: page === "pos" ? "dashboard" : page || "dashboard",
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
  const { go, catalog, notify } = useStore(),
    [q, set] = useState(""),
    [from, to] = period(4),
    [range, setRange] = useState<Row>({ period: periods[4], from, to }),
    [busy, setBusy] = useState<"" | "all" | "fin">("");

  async function downloadBundle(type: "all" | "fin") {
    setBusy(type);
    try {
      const mod = await import("./download");
      if (type === "all")
        await mod.downloadComprehensivePdf(
          { from: range.from, to: range.to },
          catalog,
        );
      else
        await mod.downloadFinancialPdf(
          { from: range.from, to: range.to },
          catalog,
        );
      notify("Laporan PDF berhasil diunduh.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Pusat Laporan</h1>
          <p>
            Pilih rentang tanggal lalu unduh laporan lengkap PDF atau buka per
            kategori.
          </p>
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

      <section className="panel padded reportExportBar">
        <div className="row" style={{ flexWrap: "wrap", gap: 14 }}>
          <div>
            <h2>Unduh Laporan PDF Berdasarkan Tanggal</h2>
            <small>
              Mencakup Laba Rugi, Neraca Sederhana, Penjualan, Barang Masuk,
              Pembayaran, Retur, dan Stok.
            </small>
          </div>
          <div className="tools">
            <Range
              value={range}
              change={(p) => setRange({ ...range, ...p })}
            />
            <Button
              variant="outline"
              disabled={!!busy}
              onClick={() => downloadBundle("fin")}
            >
              <FileDown />
              {busy === "fin" ? "Menyiapkan…" : "Laba Rugi & Neraca (PDF)"}
            </Button>
            <Button
              variant="primary"
              disabled={!!busy}
              onClick={() => downloadBundle("all")}
            >
              <FileDown />
              {busy === "all" ? "Menyiapkan…" : "Unduh Semua Laporan (PDF)"}
            </Button>
          </div>
        </div>
      </section>

      <div className="directory" style={{ marginTop: 18 }}>
        <button className="panel row" onClick={() => go("financial")}>
          <span className="reportIcon tint1">
            <Scale />
          </span>
          Laporan Keuangan (Laba Rugi &amp; Neraca)
          <ArrowUpRight />
        </button>
        {Object.entries(reports)
          .filter(([, v]) => v.toLowerCase().includes(q.toLowerCase()))
          .map(([k, v], i) => (
            <button
              className="panel row"
              key={k}
              onClick={() =>
                go("reports", {
                  kind: k,
                  ...(range.from ? { from: range.from } : {}),
                  ...(range.to ? { to: range.to } : {}),
                })
              }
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
    [modal, show] = useState<Row | undefined>(() =>
      location.hash.split("?")[0] === "#pos"
        ? { type: "pos", row: route().f }
        : undefined,
    ),
    [{ page, f }, navigate] = useState(route),
    [syncing, sync] = useState(false);
  const u = catalog.user;
  const can = (p: string) => u.role === "admin" || u.permissions.includes(p);
  const allowed = (k: string) =>
    !(
      (["users", "audit", "settings"].includes(k) && !can("manage")) ||
      (["account", "financial"].includes(k) && !can("finance")) ||
      (k === "reports" && !can("reports") && !can("finance")) ||
      (k === "pos" && !can("operations"))
    );
  const go = (k: string, p: Row = {}) => {
    if (k === "pos") {
      toggle(false);
      if (allowed(k)) open("pos", p);
      return;
    }
    location.hash = k + (query(p) ? "?" + query(p) : "");
    toggle(false);
    show(undefined);
  };
  const close = () => {
      show(undefined);
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
    },
    open = (type: string, row: Row = {}) => {
      notify("");
      show({ type, row });
    };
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
    if (location.hash.split("?")[0] === "#pos")
      history.replaceState(null, "", "#dashboard");
    let lastHash = location.hash;
    const nav = () => {
      if (location.hash.split("?")[0] === "#pos") {
        open("pos", route().f);
        history.replaceState(null, "", lastHash || "#dashboard");
        return;
      }
      lastHash = location.hash;
      navigate(route());
      close();
      if (window.scrollY > 120) window.scrollTo({ top: 0, behavior: "smooth" });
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
  useEffect(() => {
    document.title = catalog.shop?.name || "iStore";
  }, [catalog.shop?.name]);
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
  else if (page === "financial") content = <Financial />;
  else if (report && !kind) content = <ReportDirectory />;
  else if (page === "settings")
    content = (
      <>
        <div className="pageHead">
          <h1>Pengaturan</h1>
        </div>
        <section className="panel padded stack">
          <h2>Identitas toko</h2>
          <div className="shopIdentityRow">
            {catalog.shop.logo ? (
              <img
                src={catalog.shop.logo}
                alt={catalog.shop.name}
                className="logoPreview"
              />
            ) : (
              <span className="brandBadge">
                <Smartphone />
              </span>
            )}
            <div>
              <b>{catalog.shop.name}</b>
              <p style={{ margin: 0 }}>
                {[catalog.shop.address, catalog.shop.phone]
                  .filter(Boolean)
                  .join(" · ") || "Alamat & nomor telepon belum diisi"}
              </p>
            </div>
          </div>
          <Button onClick={() => open("settings", catalog.shop)}>
            Edit identitas &amp; logo toko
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
            {catalog.shop.logo ? (
              <motion.img
                layoutId="brand-mark"
                src={catalog.shop.logo}
                alt={catalog.shop.name}
                className="shopLogoMark"
                transition={{ type: "spring", stiffness: 340, damping: 28 }}
              />
            ) : (
              <motion.span
                layoutId="brand-mark"
                className="brandBadge"
                transition={{ type: "spring", stiffness: 340, damping: 28 }}
              >
                <Smartphone />
              </motion.span>
            )}
            <motion.span layoutId="brand-text" className="brandNameText">
              {catalog.shop.name || "iStore"}
            </motion.span>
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
                  .map(([k, label, Icon]) => {
                    const isActive =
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
                      (k === "settings" && ["audit", "users"].includes(page));
                    return (
                      <button
                        key={k}
                        aria-label={label}
                        title={label}
                        onClick={() => go(k)}
                        className={isActive ? "active" : ""}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="nav-active-pill"
                            className="navActiveBg"
                            transition={{
                              type: "spring",
                              stiffness: 420,
                              damping: 32,
                            }}
                          />
                        )}
                        <Icon />
                        <span>{label}</span>
                      </button>
                    );
                  })}
              </section>
            ))}
          </nav>
          <div className="profile">
            <div className="avatar">{u.name.slice(0, 2).toUpperCase()}</div>
            <div>
              <strong>{u.name}</strong>
              <small>{u.role === "admin" ? "Master" : "Karyawan"}</small>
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
            <Shortcuts
              links={links.filter(([k]) => allowed(k)).map(([k, l]) => [k, l])}
            />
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
                <ShoppingCart />
                <span>Penjualan baru</span>
              </Button>
            )}
          </header>
          <main>
            <motion.div
              key={page + ":" + (kind || "")}
              className="pageStage"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<Loading />}>{content}</Suspense>
            </motion.div>
          </main>
        </div>
        <footer className="appFooter">
          <div className="copyrightPill">
            <img
              src="/daysheet-logo.png"
              alt="DaySheet.id"
              decoding="async"
            />
            <span>
              Copyright &copy; 2027 by <b>DaySheet.id</b>
            </span>
          </div>
        </footer>
        <BottomNav page={page} menu={() => toggle(true)} />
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
                        sessionStorage.removeItem("pos:" + u.id);
                        sessionStorage.removeItem("receive:" + u.id);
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
              {modal.type === "pos" ? (
                can("operations") && <Checkout initial={modal.row} />
              ) : (
                <Editor
                  key={modal.type + modal.row.id}
                  action={modal.type}
                  row={modal.row}
                />
              )}
            </Suspense>
          ))}
        <AnimatePresence>
          {message && (
            <motion.div
              role="status"
              className="toast"
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
            >
              {message}
              <button onClick={() => notify("")}>
                <X />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </StoreContext.Provider>
  );
}
