import { useState, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Target,
  CalendarDays,
  Landmark,
} from "lucide-react";
import { type Row, rupiah, today, days } from "../shared/meta";
import { useStore, useRemote, Failure, Loading, Button, asDate } from "./lib";
export function Count({ value }: { value: string | number }) {
  const [progress, set] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(1);
      return;
    }
    const start = performance.now();
    let frame = 0;
    function tick(t: number) {
      const f = Math.min(1, (t - start) / 530);
      set(1 - (1 - f) ** 3);
      if (f < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const s = String(value);
  return (
    <strong>
      {progress === 1
        ? value
        : s.replace(/[0-9.]+/, (n) =>
            Math.round(Number(n.replaceAll(".", "")) * progress).toLocaleString(
              "id-ID",
            ),
          )}
    </strong>
  );
}
export default function Insights() {
  const { can, go, catalog, open } = useStore(),
    finance = can("finance");
  const [selected, pick] = useState(today()),
    month = selected.slice(0, 7),
    [celebrate, show] = useState(false);
  const { data, error, retry } = useRemote("calendar?month=" + month),
    banks = useRemote(finance ? "list/account?status=Active&size=100" : "");
  const goal = catalog.shop.monthlyTarget,
    percent = goal && data ? (100 * data.current) / goal : 0;
  useEffect(() => {
    const key = "target:" + catalog.user.id + today().slice(0, 7);
    if (percent >= 100 && !localStorage.getItem(key)) {
      localStorage.setItem(key, "1");
      show(true);
      const id = setTimeout(() => show(false), 3200);
      return () => clearTimeout(id);
    }
  }, [percent >= 100]);
  if (error) return <Failure error={error} retry={retry} />;
  if (!data) return <Loading />;
  const events: Record<string, Row> = {};
  for (const x of [...data.cash, ...data.dues])
    events[x.day] = { ...events[x.day], ...x };
  const calendar: string[] = [];
  for (let day = data.start; day < data.end; day = days(day, 1))
    calendar.push(day);
  const entry = events[selected],
    settled = data.cash.filter((x: Row) => x.day <= today());
  const sum = (key: string) =>
    settled.reduce((n: number, x: Row) => n + x[key], 0);
  const label = new Date(data.start).toLocaleDateString("id-ID", {
    year: "numeric",
    month: "long",
  });
  return (
    <div className="insights">
      <section className="panel padded stack targetBox">
        <div className="row">
          <h2>
            <Target />
            Omzet bulan ini
          </h2>
          {can("manage") && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => open("settings", catalog.shop)}
            >
              Atur target
            </Button>
          )}
        </div>
        <button
          className="goal"
          onClick={() =>
            go("outgoing", { from: today().slice(0, 7) + "-01", to: today() })
          }
        >
          <Count value={rupiah(data.current)} />
          <small>
            {data.previous
              ? ((data.current / data.previous - 1) * 100).toLocaleString(
                  "id-ID",
                  { maximumFractionDigits: 1, signDisplay: "always" },
                ) + "% dari periode yang sama bulan lalu"
              : "Bulan lalu belum ada omzet di periode yang sama"}
          </small>
        </button>
        {!!goal && (
          <>
            <div className="track">
              <i style={{ width: Math.min(100, percent) + "%" }} />
            </div>
            <div className="row">
              <b>{Math.floor(percent)}%</b>Target {rupiah(goal)}
            </div>
          </>
        )}
        {celebrate && (
          <div className="celebrate" aria-label="Target tercapai">
            {Array.from({ length: 32 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: i * 3 + "%",
                  background: ["#ffbe41", "#12bc8c", "#4583ff"][i % 3],
                  animationDelay: (i % 8) * 0.1 + "s",
                }}
              />
            ))}
          </div>
        )}
        {finance && (
          <>
            <h3>Arus kas tercatat · {label}</h3>
            {["income", "expense"].map((k, i) => (
              <div className="flowBar" key={k}>
                <div className="row">
                  {i ? "Keluar" : "Masuk"}
                  <b>{rupiah(sum(k))}</b>
                </div>
                <div className="track">
                  <i
                    style={{
                      background: i ? "#ed9968" : "#159b80",
                      width:
                        (sum(k) * 100) /
                          Math.max(sum("income"), sum("expense"), 1) +
                        "%",
                    }}
                  />
                </div>
              </div>
            ))}
          </>
        )}
      </section>
      <section className="panel padded stack schedule">
        <div className="row">
          <h2>
            <CalendarDays /> Pembayaran
          </h2>
          <button onClick={() => pick(today())}>Hari ini</button>
        </div>
        <div className="row">
          <Button
            aria-label="Bulan lalu"
            size="icon"
            variant="ghost"
            onClick={() => pick(days(data.start, -1))}
          >
            <ChevronLeft />
          </Button>
          <b>{label}</b>
          <Button
            aria-label="Bulan depan"
            size="icon"
            variant="ghost"
            onClick={() => pick(data.end)}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="calendar">
          {["Sn", "Sl", "Rb", "Km", "Jm", "Sb", "Mg"].map((x) => (
            <small key={x}>{x}</small>
          ))}
          {calendar.map((day, i) => (
            <button
              key={day}
              style={
                i
                  ? {}
                  : {
                      gridColumnStart:
                        1 + ((new Date(day).getUTCDay() + 6) % 7),
                    }
              }
              aria-label={asDate(day)}
              aria-pressed={selected === day}
              className={events[day]?.due ? "due" : events[day] ? "cash" : ""}
              onClick={() => pick(day)}
            >
              {+day.slice(-2)}
            </button>
          ))}
        </div>
        <small>
          {asDate(selected)} ·{" "}
          {entry ? "Pilih nominal untuk rincian" : "Tidak ada jadwal"}
        </small>
        {!!entry?.due && (
          <button
            className="row"
            onClick={() => go("outgoing", { due: 1, calendar: selected })}
          >
            Cicilan jatuh tempo <b>{rupiah(entry.due)}</b>
          </button>
        )}
        {!!(entry?.income || entry?.expense) && (
          <button
            className="row"
            onClick={() => go("payments", { calendar: selected })}
          >
            {selected > today() ? "Proyeksi bersih" : "Arus kas bersih"}{" "}
            <b>{rupiah(entry.income - entry.expense)}</b>
          </button>
        )}
      </section>
      {finance && (
        <div className="bankCards">
          {banks.error ? (
            <Failure error={banks.error} retry={banks.retry} />
          ) : (
            banks.data?.rows.map((b: Row) => (
              <button
                className="panel"
                key={b.id}
                onClick={() => open("detail", { kind: "account", record: b })}
              >
                <span>
                  <Landmark />
                  {b.name}
                </span>
                <strong>{rupiah(b.bankBalance)}</strong>
                <small>Belum cair {rupiah(b.pending)}</small>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
