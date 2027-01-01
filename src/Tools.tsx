import { useState, useEffect } from "react";
import {
  Bell,
  Command,
  Sun,
  Moon,
  Plus,
  Home,
  Smartphone,
  ShoppingCart,
  PackageMinus,
  Menu,
  ArrowUpRight,
} from "lucide-react";
import { Popover } from "radix-ui";
import { type Row, today } from "../shared/meta";
import {
  api,
  useStore,
  useRemote,
  Modal,
  Button,
  Loading,
  Failure,
} from "./lib";
export function Shortcuts({ links }: { links: string[][] }) {
  const { go, open, can, refresh, revision } = useStore();
  const [dark, theme] = useState(
      () => localStorage.getItem("theme") === "dark",
    ),
    [palette, show] = useState(false),
    [text, search] = useState("");
  const { data, error, retry } = useRemote("alerts");
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    let active = true,
      stamp = "",
      reading = false;
    async function sync() {
      if (document.hidden || reading) return;
      reading = true;
      try {
        const r = await api("revision"),
          next = today() + "/" + r.revision;
        if (active && stamp && stamp !== next) await refresh();
        stamp = next;
      } catch {
      } finally {
        reading = false;
      }
    }
    void sync();
    const timer = setInterval(sync, 15000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [revision]);
  function commands() {
    show(true);
    search("");
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (document.querySelector('[role="dialog"],.popupList') || e.repeat)
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        commands();
      }
      if (
        e.altKey &&
        can("operations") &&
        ["n", "i"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        if (e.key.toLowerCase() === "n") go("pos");
        else open("receive");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  const actions: [string, () => void, string?][] = [
    ...(can("operations")
      ? ([
          ["Penjualan baru", () => go("pos"), "Alt N"],
          ["Penerimaan barang", () => open("receive"), "Alt I"],
          ["Retur pelanggan", () => open("pickReturn")],
          ["Retur ke supplier", () => open("supplierReturn")],
        ] as [string, () => void, string?][])
      : []),
  ];
  const matches = [
    ...actions,
    ...links
      .filter(([k]) => k !== "pos")
      .map(([k, label]): [string, () => void] => [label, () => go(k)]),
  ].filter(([label]) => label.toLowerCase().includes(text.toLowerCase()));
  const alerts: [string, string, string, Row][] = [
    ["settling", "Dana cair hari ini atau besok", "payments", { settling: 1 }],
    [
      "due",
      "Cicilan terlambat atau jatuh tempo dalam 7 hari",
      "outgoing",
      { due: 1, dueBefore: data?.soon },
    ],
    [
      "warranty",
      "Garansi berakhir dalam 7 hari",
      "warranties",
      { endBefore: data?.soon },
    ],
    ["pending", "Retur menunggu keputusan", "returns", { status: "Pending" }],
    ["transit", "Unit dalam perjalanan", "units", { status: "Transit" }],
  ];
  const active = alerts.filter(([k]) => data?.[k]);
  return (
    <div className="shortTools">
      <button
        title="Perintah cepat (Ctrl K)"
        aria-label="Perintah cepat"
        onClick={commands}
      >
        <Command />
      </button>
      <button
        title="Ganti tema"
        aria-label="Ganti tema"
        onClick={() => theme(!dark)}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
      <Popover.Root>
        <Popover.Trigger aria-label="Notifikasi" title="Notifikasi">
          <Bell />
          {!!active.length && <i />}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            collisionPadding={10}
            sideOffset={9}
            className="popupList alerts"
          >
            <h3>Perlu diperiksa</h3>
            {error ? (
              <Failure error={error} retry={retry} />
            ) : !data ? (
              <Loading />
            ) : active.length ? (
              active.map(([k, label, page, f]) => (
                <Popover.Close
                  key={k}
                  className="row"
                  onClick={() => go(page, f)}
                >
                  {label}
                  <b>{data[k]}</b>
                </Popover.Close>
              ))
            ) : (
              <small>Semua beres.</small>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {!!actions.length && (
        <Popover.Root>
          <Popover.Trigger aria-label="Tambah cepat" title="Tambah cepat">
            <Plus />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              className="popupList"
              sideOffset={9}
              align="end"
              collisionPadding={10}
            >
              {actions.map(([label, run]) => (
                <Popover.Close key={label} onClick={run}>
                  {label}
                </Popover.Close>
              ))}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
      {palette && (
        <Modal title="Perintah cepat" onClose={() => show(false)}>
          <div className="padded dialogScroll commands">
            <input
              autoFocus
              placeholder="Cari halaman atau tindakan"
              value={text}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches.length) {
                  show(false);
                  matches[0][1]();
                }
              }}
            />
            {matches.map(([label, run, hint]) => (
              <Button
                variant="ghost"
                key={label}
                onClick={() => {
                  show(false);
                  run();
                }}
              >
                {label}
                {hint ? <kbd>{hint}</kbd> : <ArrowUpRight />}
              </Button>
            ))}
            {!matches.length && <small>Tidak ada hasil.</small>}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function BottomNav({ page, menu }: { page: string; menu: () => void }) {
  const { go, can } = useStore();
  return (
    <div className="bottomNav">
      {[Home, Smartphone, ShoppingCart, PackageMinus, Menu].map((Icon, i) => {
        const k = ["dashboard", "units", "pos", "outgoing", "menu"][i];
        if (i === 2 && !can("operations")) return null;
        return (
          <button
            key={k}
            className={page === k ? "current" : k}
            onClick={() => (i === 4 ? menu() : go(k))}
          >
            <Icon />
            {["Beranda", "Stok", "Jual", "Keluar", "Menu"][i]}
          </button>
        );
      })}
    </div>
  );
}
