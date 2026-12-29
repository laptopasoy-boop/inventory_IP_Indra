import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Package,
  Wallet,
  ShoppingBag,
  ChartNoAxesCombined,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Boxes,
} from "lucide-react";
import { today, days, age, rupiah, type Row } from "../shared/meta";
import { period, periods, actions } from "../shared/reports";
import {
  useStore,
  Range,
  Choose,
  Button,
  useRemote,
  query,
  Loading,
  Failure,
  Empty,
  asDate,
} from "./lib";
import Records from "./Records";
const colors = [
  "#007956",
  "#37b78e",
  "#92dac0",
  "#a9b9b5",
  "#cfdad6",
  "#e8eeeb",
];
const DIMS: Record<string, string> = {
  model: "Model",
  location: "Lokasi",
  type: "Jenis",
  capacity: "Kapasitas",
  color: "Warna",
  supplier: "Pemasok",
  age: "Umur stok",
};
function breakdown(rows: Row[], k: string, names: Row) {
  const groups = new Map<string, number>();
  for (const r of rows) {
    const n = age(r.date);
    const label =
      k === "age"
        ? n <= 30
          ? "0–30 hari"
          : n <= 60
            ? "31–60 hari"
            : n <= 90
              ? "61–90 hari"
              : "> 90 hari"
        : names[r[k]] || "Lainnya";
    groups.set(label, (groups.get(label) || 0) + r.n);
  }
  return [...groups]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}
function Bars({ data }: { data: Row[] }) {
  if (!data.length) return <Empty />;
  return (
    <div className="bars">
      {data.map((d) => (
        <div key={d.name}>
          <div className="row">
            <span>{d.name}</span>
            <b>{d.value} unit</b>
          </div>
          <div className="track">
            <i style={{ width: (100 * d.value) / data[0].value + "%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}
const metric: Record<string, string> = {
  total: "Penjualan",
  profit: "Laba kotor",
  flow: "Masuk & keluar",
  change: "Perubahan bersih",
};
export default function Dashboard({ overview }: { overview: boolean }) {
  const { catalog, go, can } = useStore();
  const [from, to] = period(4),
    [f, filter] = useState<Row>({ period: periods[4], from, to }),
    [dim, dimension] = useState("model"),
    [m, mode] = useState("total");
  const { data, error, retry } = useRemote("dashboard?" + query(f));
  const stock = (s: string) =>
    data?.stock.find((r: Row) => r.status === s)?.n || 0;
  const sum = (key: string) =>
    (data?.series || []).reduce((a: number, x: Row) => a + x[key], 0);
  const value =
    data?.stock.find((x: Row) => x.status === "Available")?.value || 0;
  const dist = breakdown(data?.distribution || [], dim, catalog.names);
  const pie =
    dist.length > 6
      ? [
          ...dist.slice(0, 5),
          {
            name: "Lainnya",
            value: dist.slice(5).reduce((s, r) => s + r.value, 0),
          },
        ]
      : dist;
  const points: Row[] = data?.series || [],
    start = f.from || points[0]?.date || today(),
    end = f.to || today();
  const filled: Row[] = [];
  if (new Date(end).getTime() - new Date(start).getTime() <= 366 * 86400000) {
    const lookup = new Map(points.map((p) => [p.date, p]));
    for (let d = start; d <= end; d = days(d, 1))
      filled.push(
        lookup.get(d) || {
          date: d,
          total: 0,
          profit: 0,
          received: 0,
          out: 0,
          returned: 0,
        },
      );
  }
  const chart = (filled.length ? filled : points).map((p) => ({
    ...p,
    change: p.change || 0,
  }));
  const top = (data?.sold || []).map((r: Row) => ({
    name: catalog.names[r.model],
    value: r.n,
  }));
  const stats = overview
    ? [
        [Package, "Tersedia", stock("Available") + " unit"],
        [Wallet, "Nilai persediaan", rupiah(value)],
        [
          Boxes,
          "Rata-rata modal",
          rupiah(Math.round(value / (stock("Available") || 1))),
        ],
        [ShoppingBag, "Dipesan", stock("Reserved") + " unit"],
      ]
    : [
        [
          Package,
          "Unit tersedia",
          stock("Available") + " unit",
          "Stok saat ini",
        ],
        [Wallet, "Nilai persediaan", rupiah(value), "Stok saat ini"],
        [
          ShoppingBag,
          "Total penjualan",
          rupiah(sum("total")),
          "Periode terpilih",
        ],
        can("finance")
          ? [
              ChartNoAxesCombined,
              "Laba kotor",
              rupiah(sum("profit")),
              "Periode terpilih",
            ]
          : [
              ChartNoAxesCombined,
              "Transaksi",
              data?.transactions,
              "Periode terpilih",
            ],
      ];
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>{overview ? "Stock Overview" : "Dashboard"}</h1>
          <p>
            {overview
              ? "Rincian unit tersedia saat ini."
              : "Ringkasan operasional dan penjualan toko."}
          </p>
        </div>
        {overview ? (
          can("reports") && (
            <Button onClick={() => go("reports", { kind: "overview" })}>
              Laporan <ArrowUpRight />
            </Button>
          )
        ) : (
          <Range value={f} change={(p) => filter({ ...f, ...p })} />
        )}
      </div>
      {error ? (
        <Failure error={error} retry={retry} />
      ) : !data ? (
        <div className="panel skeleton">
          <Loading />
        </div>
      ) : (
        <>
          <section className="stats panel">
            {stats.map(([Icon, label, v, caption]: any) => (
              <div key={label}>
                <span>
                  <Icon />
                  {label}
                </span>
                <strong>{v}</strong>
                {caption && <small>{caption}</small>}
              </div>
            ))}
          </section>
          {overview ? (
            <>
              <div className="three">
                {Object.entries(DIMS).map(([k, v]) => (
                  <section key={k} className="panel padded">
                    <h2>{v}</h2>
                    <Bars
                      data={breakdown(data.distribution, k, catalog.names)}
                    />
                  </section>
                ))}
              </div>
              <Records kind="overview" params={{}} embedded />
            </>
          ) : (
            <>
              <div className="dashgrid">
                <section className="panel padded chart">
                  <div className="row">
                    <h2>Tren toko</h2>
                    <Choose
                      options={Object.entries(metric)
                        .filter(([id]) => id !== "profit" || can("finance"))
                        .map(([id, name]) => ({ id, name }))}
                      value={m}
                      onChange={mode}
                    />
                  </div>
                  <div className="legend">
                    {(m === "flow" ? ["Masuk", "Keluar"] : [metric[m]]).map(
                      (label, i) => (
                        <span key={label}>
                          <i
                            style={{ background: i ? "#9caeaa" : colors[0] }}
                          />
                          {label}
                        </span>
                      ),
                    )}
                  </div>
                  <div className="plot">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={chart}
                        margin={{ top: 8, right: 15, bottom: 0, left: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="shade"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop stopColor="#00976d" stopOpacity=".2" />
                            <stop
                              offset="1"
                              stopColor="#00976d"
                              stopOpacity=".01"
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          vertical={false}
                          strokeDasharray="3 4"
                          stroke="#e3e9e6"
                        />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(d) =>
                            asDate(d).split(" ").slice(0, 2).join(" ")
                          }
                          minTickGap={25}
                          tickLine={false}
                          axisLine={false}
                          fontSize={11}
                        />
                        <YAxis
                          tickFormatter={(v) =>
                            Math.abs(v) >= 1e6 ? v / 1e6 + " jt" : v
                          }
                          width={48}
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          labelFormatter={(v) => asDate(String(v))}
                          formatter={(v) =>
                            ["total", "profit"].includes(m)
                              ? rupiah(Number(v))
                              : String(v) + " unit"
                          }
                        />
                        {(m === "flow" ? ["received", "out"] : [m]).map(
                          (key, i) => (
                            <Area
                              key={key}
                              dataKey={key}
                              name={metric[key] || (i ? "Keluar" : "Masuk")}
                              type="monotone"
                              stroke={i ? "#97aaa4" : colors[0]}
                              strokeWidth={2.3}
                              fill={i ? "transparent" : "url(#shade)"}
                              dot={chart.length < 3}
                              isAnimationActive={false}
                            />
                          ),
                        )}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flow">
                    {[
                      ["Masuk", sum("received")],
                      ["Keluar", sum("out")],
                      [
                        "Terjual",
                        top.reduce((a: number, b: Row) => a + b.value, 0),
                      ],
                      ["Retur", sum("returned")],
                      ["Transaksi", data.transactions],
                    ].map(([label, n]) => (
                      <div key={label}>
                        <small>{label}</small>
                        <b>{n}</b>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="panel padded">
                  <div className="row">
                    <h2>Komposisi stok</h2>
                    <Choose
                      value={dim}
                      options={Object.entries(DIMS).map(([id, name]) => ({
                        id,
                        name,
                      }))}
                      onChange={dimension}
                    />
                  </div>
                  <div className="donut">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          dataKey="value"
                          data={pie}
                          innerRadius="72%"
                          outerRadius="97%"
                          paddingAngle={2}
                          startAngle={90}
                          endAngle={-270}
                          isAnimationActive={false}
                        >
                          {pie.map((p, i) => (
                            <Cell key={p.name} fill={colors[i]} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div>
                      <b>{stock("Available")}</b>
                      <small>Tersedia</small>
                    </div>
                  </div>
                  {pie.map((p, i) => (
                    <div key={p.name} className="dist">
                      <i style={{ background: colors[i] }} />
                      {p.name}
                      <b>{p.value}</b>
                      <small>
                        {Math.round((p.value * 100) / stock("Available"))}%
                      </small>
                    </div>
                  ))}
                </section>
              </div>
              <div className="dashgrid">
                <section className="panel padded">
                  <div className="row">
                    <h2>Aktivitas terbaru</h2>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => go("history", f)}
                    >
                      Lihat semua
                      <ArrowRight />
                    </Button>
                  </div>
                  {data.activity.map((r: Row) => (
                    <div className="activity" key={r.id}>
                      {r.action === "sell" ? (
                        <ArrowUpRight />
                      ) : (
                        <ArrowDownLeft />
                      )}
                      <div>
                        <b>{actions[r.action] || r.action}</b>
                        <small>{r.ref}</small>
                      </div>
                      <span>{asDate(r.date)}</span>
                      <strong>{r.amount ? rupiah(r.amount) : "—"}</strong>
                    </div>
                  ))}
                  {!data.activity.length && <Empty />}
                </section>
                <section className="panel padded">
                  <h2>Model terlaris</h2>
                  <Bars data={top.slice(0, 6)} />
                </section>
              </div>
              <div className="three">
                {["age", "location", "type"].map((k) => (
                  <section key={k} className="panel padded">
                    <h2>{DIMS[k]} · saat ini</h2>
                    <Bars
                      data={breakdown(data.distribution, k, catalog.names)}
                    />
                  </section>
                ))}
              </div>
              <p className="hint">
                Nilai stok dihitung dari unit tersedia saat ini. Penjualan dan
                laba mengikuti tanggal invoice dengan retur dan pembatalan
                terkini. Perubahan bersih mengikuti setiap pergerakan ke dan
                dari status tersedia.
              </p>
            </>
          )}
        </>
      )}
    </>
  );
}
