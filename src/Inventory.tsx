import { useState, useRef, type ReactNode } from "react";
import { ContextMenu as Menu, HoverCard, Popover } from "radix-ui";
import {
  Smartphone,
  Columns3,
  Table2,
  LayoutGrid,
  Kanban,
  Bookmark,
  Check,
  X,
  Pencil,
  Undo2,
} from "lucide-react";
import { labels } from "../shared/reports";
import { rupiah, shortIMEI, type Row } from "../shared/meta";
import {
  Button,
  MoneyInput,
  useStore,
  run,
  format,
  Badge,
  Choose,
} from "./lib";
const stages = ["Transit", "Maintenance", "Available"];
const views = ["Tabel", "Kartu", "Per Status"];
function useStored<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") ?? initial;
    } catch {
      return initial;
    }
  });
  return [
    value,
    (v: T) => {
      set(v);
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {}
    },
  ] as const;
}
export function useInventory(active: boolean, fields: string[]) {
  const { catalog, notify, refresh, go, can } = useStore(),
    admin = catalog.user.role === "admin";
  const prefix = "inventory:" + catalog.user.id;
  const [view, mode] = useStored(prefix + ":view", 0),
    [hidden, hide] = useStored<string[]>(prefix + ":hidden", fields.slice(9)),
    [saved, save] = useStored<Row[]>(prefix + ":saved", []);
  const [expanded, expand] = useState(""),
    [previous, remember] = useState<Row>(),
    saving = useRef(false);
  async function change(r: Row, patch: Row, undo = false) {
    if (saving.current || !admin) return;
    saving.current = true;
    try {
      await run(
        "editUnit",
        { ...r, stage: r.status, ...patch },
        crypto.randomUUID(),
      );
      remember(undo ? undefined : r);
      notify(undo ? "Perubahan dibatalkan" : "Unit diperbarui");
      await refresh();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      saving.current = false;
    }
  }
  function move(r: Row, status: string) {
    if (!stages.includes(r.status) || status === r.status) return;
    if (status === "Sold") {
      if (r.status === "Available" && can("operations")) go("pos", { q: r.id });
      else notify("Hanya unit siap jual yang bisa dijual.");
      return;
    }
    if (!admin || !stages.includes(status)) return;
    if (
      status === "Transit" &&
      r.date &&
      !confirm("Pindahkan ke Dalam Perjalanan dan kosongkan tanggal masuk?")
    )
      return;
    change(r, { stage: status });
  }
  return {
    active,
    admin,
    view,
    mode,
    fields,
    hidden,
    hide,
    saved,
    save,
    expanded,
    expand,
    previous,
    change,
    move,
  };
}
type View = ReturnType<typeof useInventory>;
export function InventoryBar({
  v,
  filters,
  apply,
}: {
  v: View;
  filters: Row;
  apply: (f: Row) => void;
}) {
  return (
    <div className="inventoryBar">
      <div className="switcher">
        {[Table2, LayoutGrid, Kanban].map((Icon, i) => (
          <button
            key={i}
            aria-pressed={v.view === i}
            title={views[i]}
            onClick={() => v.mode(i)}
          >
            <Icon />
            {views[i]}
          </button>
        ))}
      </div>
      {v.view === 0 && (
        <Popover.Root>
          <Popover.Trigger asChild>
            <Button size="sm">
              <Columns3 />
              Kolom
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              className="popupList"
              sideOffset={6}
              collisionPadding={10}
            >
              {v.fields.map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={!v.hidden.includes(k)}
                    disabled={k === "model"}
                    onChange={(e) =>
                      v.hide(
                        e.target.checked
                          ? v.hidden.filter((x) => x !== k)
                          : [...v.hidden, k],
                      )
                    }
                  />
                  {labels[k] || k}
                </label>
              ))}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="sm">
            <Bookmark />
            Filter tersimpan
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="popupList"
            sideOffset={6}
            collisionPadding={10}
          >
            <form
              className="tools"
              onSubmit={(e) => {
                e.preventDefault();
                const title = String(
                  new FormData(e.currentTarget).get("title"),
                ).trim();
                if (title) {
                  v.save([
                    ...v.saved.filter((x) => x.title !== title),
                    { title, filters },
                  ]);
                  e.currentTarget.reset();
                }
              }}
            >
              <input
                name="title"
                maxLength={40}
                required
                placeholder="Nama filter"
              />
              <Button type="submit" size="sm">
                Simpan
              </Button>
            </form>
            {v.saved.map((x, i) => (
              <div className="row" key={i}>
                <Popover.Close onClick={() => apply(x.filters)}>
                  {x.title}
                </Popover.Close>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Hapus filter"
                  onClick={() => v.save(v.saved.filter((y) => y !== x))}
                >
                  <X />
                </Button>
              </div>
            ))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {v.previous && (
        <Button
          size="sm"
          onClick={() =>
            v.change(
              { ...v.previous, version: v.previous!.version + 1 },
              {},
              true,
            )
          }
        >
          <Undo2 />
          Urungkan edit
        </Button>
      )}
    </div>
  );
}
export function UnitMenu({ r, children }: { r: Row; children: ReactNode }) {
  const { open, go, can, catalog } = useStore();
  return (
    <Menu.Root>
      <Menu.Trigger asChild>{children}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="popupList">
          <Menu.Item
            onSelect={() => open("detail", { kind: "units", record: r })}
          >
            Detail & riwayat
          </Menu.Item>
          {r.status === "Available" && can("operations") && (
            <Menu.Item onSelect={() => go("pos", { q: r.id })}>
              Jual unit
            </Menu.Item>
          )}
          {stages.includes(r.status) && catalog.user.role === "admin" && (
            <Menu.Item onSelect={() => open("editUnit", r)}>
              Edit unit
            </Menu.Item>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
export function UnitCard({ r }: { r: Row }) {
  const { catalog } = useStore();
  return (
    <div className="unitCard">
      {r.photo ? (
        <img loading="lazy" src={"/api/photos/" + r.photo} alt="" />
      ) : (
        <Smartphone />
      )}
      <b>
        {catalog.names[r.model]} · {catalog.names[r.color]}
      </b>
      <small>
        {catalog.names[r.capacity]} · {shortIMEI(r.imei) || r.id.slice(-6)} ·{" "}
        {format(catalog, "battery", r.battery)}
      </small>
      <strong>{rupiah(r.recommended)}</strong>
      <Badge value={r.status} />
    </div>
  );
}
export function Board({ rows, v }: { rows: Row[]; v: View }) {
  const { open, can } = useStore(),
    [over, hover] = useState("");
  const card = (r: Row) => (
    <UnitMenu key={r.id} r={r}>
      <button
        className="panel"
        draggable={
          v.view === 2 &&
          stages.includes(r.status) &&
          (v.admin || (can("operations") && r.status === "Available"))
        }
        onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)}
        onDragEnd={() => hover("")}
        onClick={() => open("detail", { kind: "units", record: r })}
      >
        <UnitCard r={r} />
      </button>
    </UnitMenu>
  );
  if (v.view === 1) return <div className="cards">{rows.map(card)}</div>;
  return (
    <>
      <small className="boardHint">
        Unit di halaman ini · Seret unit siap jual ke Terjual untuk membuka POS.
      </small>
      <div className="board">
        {Array.from(
          new Set([...stages, "Sold", ...rows.map((r) => r.status)]),
        ).map((k) => {
          const items = rows.filter((x) => x.status === k);
          return (
            <div
              key={k}
              className={over === k ? "over" : ""}
              onDragOver={(e) => {
                e.preventDefault();
                hover(k);
              }}
              onDrop={(e) => {
                e.preventDefault();
                hover("");
                const row = rows.find(
                  (x) => x.id === e.dataTransfer.getData("text/plain"),
                );
                if (row) v.move(row, k);
              }}
            >
              <div className="row">
                <Badge value={k} />
                <b>{items.length}</b>
              </div>
              {items.map(card)}
            </div>
          );
        })}
      </div>
    </>
  );
}
export function UnitCell({
  r,
  k,
  v,
  children,
}: {
  r: Row;
  k: string;
  v: View;
  children: ReactNode;
}) {
  const [editing, edit] = useState(false),
    [draft, set] = useState<number | undefined>(r[k]);
  if (k === "model")
    return (
      <HoverCard.Root openDelay={350}>
        <HoverCard.Trigger asChild>{children}</HoverCard.Trigger>
        <HoverCard.Portal>
          <HoverCard.Content
            className="popupList"
            side="right"
            collisionPadding={12}
          >
            <UnitCard r={r} />
          </HoverCard.Content>
        </HoverCard.Portal>
      </HoverCard.Root>
    );
  if (
    !v.admin ||
    !stages.includes(r.status) ||
    !["battery", "recommended", "status"].includes(k)
  )
    return children;
  return (
    <div
      className="inlineEdit"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") edit(false);
      }}
    >
      {editing ? (
        k === "status" ? (
          <Choose
            options={stages}
            value={r.status}
            onChange={(stage) => {
              edit(false);
              v.move(r, stage);
            }}
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              edit(false);
              if (draft !== r[k]) v.change(r, { [k]: draft });
            }}
          >
            {k === "battery" ? (
              <input
                autoFocus
                type="number"
                min={0}
                max={100}
                required
                value={draft ?? ""}
                onChange={(e) =>
                  set(
                    e.target.value === "" ? undefined : e.target.valueAsNumber,
                  )
                }
              />
            ) : (
              <MoneyInput name={k} required value={draft} change={set} />
            )}
            <button aria-label="Simpan">
              <Check />
            </button>
          </form>
        )
      ) : (
        <button
          title="Edit langsung"
          onClick={() => {
            set(r[k]);
            edit(true);
          }}
        >
          {children}
          <Pencil />
        </button>
      )}
      {editing && (
        <button aria-label="Batal edit" onClick={() => edit(false)}>
          <X />
        </button>
      )}
    </div>
  );
}
