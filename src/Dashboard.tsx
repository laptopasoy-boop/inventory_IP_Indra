import { useState } from "react";
import { motion } from "motion/react";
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
  FileDown,
  Plus,
  PackagePlus,
  ClipboardCheck,
} from "lucide-react";
import { today, days, rupiah, type Row } from "../shared/meta";
import { period, periods, actions } from "../shared/reports";
import {
  useStore,
  Range,
  Choose,
  Button,
  useRemote,
  query,
  Failure,
  Empty,
  asDate,
} from "./lib";
import Insights, { Count } from "./Insights";
import Records from "./Records";
const colors = [
  "#2563eb",
  "#3b82f6",
  "#38bdf8",
  "#60a5fa",
  "#93c5fd",
  "#cbd5e1",
];
const DIMS: Record<string, string> = {
  model: "Model",
  location: "Lokasi",
  type: "Jenis",
  capacity: "Kapasitas",
  color: "Warna",
  supplier: "Supplier",
};
function breakdown(rows: Row[], k: string, names: Row) {
  const groups = new Map<string, number>();
  for (const r of rows) {
    const label = names[r[k]] || "Lainnya";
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
      {data.map((d, idx) => (
        <div key={d.name}>
          <div className="row">
            <span>{d.name}</span>
            <b>{d.value} unit</b>
          </div>
          <div className="track">
            <motion.i
              initial={{ width: "0%" }}
              animate={{ width: (100 * d.value) / data[0].value + "%" }}
              transition={{
                duration: 0.45,
                delay: idx * 0.04,
                ease: [0.22, 1, 0.36, 1],
              }}
            />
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
  const { catalog, go, can, notify, open } = useStore();
  const [from, to] = period(4),
    [f, filter] = useState<Row>({ period: periods[4], from, to }),
    [dim, dimension] = useState("model"),
    [m, mode] = useState("total"),
    [exporting, setExporting] = useState(false);
  const { data, error, retry } = useRemote("dashboard?" + query(f));
  async function exportDashboardPdf() {
    setExporting(true);
    try {
      const { downloadComprehensivePdf } = await import("./download");
      await downloadComprehensivePdf({ from: f.from, to: f.to }, catalog);
      notify("Laporan lengkap PDF berhasil diunduh.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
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
  const finance = can("finance");
  const stats = overview
    ? [
        [Package, "Tersedia", stock("Available") + " unit"],
        [Wallet, "Nilai persediaan", rupiah(value)],
        [
          Boxes,
          "Rata-rata modal",
          rupiah(Math.round(value / (stock("Available") || 1))),
        ],
        [ShoppingBag, "Dalam perjalanan", stock("Transit") + " unit"],
      ]
    : finance
      ? [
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
          [
            ChartNoAxesCombined,
            "Laba kotor",
            rupiah(sum("profit")),
            "Periode terpilih",
          ],
        ]
      : [
          [
            Package,
            "Stok siap jual",
            stock("Available") + " unit",
            "Unit tersedia saat ini",
          ],
          [
            Boxes,
            "Dalam perjalanan",
            stock("Transit") + " unit",
            "Menunggu tiba di toko",
          ],
          [
            ShoppingBag,
            "Unit terjual",
            top.reduce((a: number, b: Row) => a + b.value, 0) + " unit",
            "Periode terpilih",
          ],
          [
            ChartNoAxesCombined,
            "Transaksi",
            data?.transactions || 0,
            "Periode terpilih",
          ],
        ];
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>{overview ? "Ringkasan Stok" : "Dashboard"}</h1>
          <p>
            {overview
              ? "Rincian unit tersedia saat ini."
              : "Ringkasan stok, penjualan, dan performa toko iPhone."}
          </p>
        </div>
        <div className="tools">
          {overview ? (
            can("reports") && (
              <Button onClick={() => go("reports", { kind: "overview" })}>
                Laporan <ArrowUpRight />
              </Button>
            )
          ) : (
            <>
              <Range value={f} change={(p) => filter({ ...f, ...p })} />
              {can("reports") && (
                <Button
                  variant="outline"
                  disabled={exporting}
                  onClick={exportDashboardPdf}
                >
                  <FileDown />
                  {exporting ? "Menyiapkan PDF…" : "Unduh Laporan PDF"}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {!overview && (
        <section className="welcomeBanner">
          <div className="welcomeCopy">
            <h2>Halo, {catalog.user.name}</h2>
            <p>
              Pantau posisi stok IMEI, arus penjualan, pencairan dana, dan
              kesehatan kas toko dalam satu tampilan.
            </p>
            {can("operations") && (
              <div className="welcomeActions">
                <button
                  type="button"
                  className="welcomePrimaryBtn"
                  onClick={() => go("pos")}
                >
                  <Plus /> Buat Penjualan
                </button>
                <button
                  type="button"
                  className="welcomeGhostBtn"
                  onClick={() => open("receive")}
                >
                  <PackagePlus /> Barang Masuk
                </button>
                <button
                  type="button"
                  className="welcomeGhostBtn"
                  onClick={() => open("count")}
                >
                  <ClipboardCheck /> Cek Fisik Stok
                </button>
              </div>
            )}
          </div>
          {data && (
            <div className="welcomeMetrics">
              <div className="welcomeMetric">
                <small>Transaksi</small>
                <strong>{data.transactions || 0}</strong>
              </div>
              <div className="welcomeMetric">
                <small>Unit Terjual</small>
                <strong>
                  {top.reduce((a: number, b: Row) => a + b.value, 0)}
                </strong>
              </div>
              <div className="welcomeMetric">
                <small>Siap Jual</small>
                <strong>{stock("Available")}</strong>
              </div>
            </div>
          )}
          <div className="welcomePhone" aria-hidden="true">
            <img
              src="/iphone-lineup.png"
              alt="iPhone 16 Pro Lineup"
              className="welcomePhoneImg"
              decoding="async"
            />
          </div>
        </section>
      )}

      {error ? (
        <Failure error={error} retry={retry} />
      ) : !data ? (
        <div className="kpiGrid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="panel kpiCard skeletonCard" />
          ))}
        </div>
      ) : (
        <>
          <section className="kpiGrid">
            {stats.map(([Icon, label, v, caption]: any, i: number) => (
              <div
                key={label}
                className="panel kpiCard"
                tabIndex={0}
                role="button"
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.click();
                }}
                onClick={() => {
                  if (overview) {
                    go("units", { status: i === 3 ? "Transit" : "Available" });
                  } else if (i === 0) {
                    go("units", { status: "Available" });
                  } else if (i === 1) {
                    go("units", { status: finance ? "Available" : "Transit" });
                  } else if (i === 2) {
                    go("outgoing", { all: 1, from: f.from, to: f.to });
                  } else {
                    if (finance) go("financial");
                    else go("history", { from: f.from, to: f.to });
                  }
                }}
              >
                <span className={"kpiIcon kpiTint" + i}>
                  <Icon />
                </span>
                <div className="kpiBody">
                  <span className="kpiLabel">{label}</span>
                  <Count value={v} />
                  {caption && <small>{caption}</small>}
                </div>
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
              {finance && (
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
                        onClick={(state) => {
                          const day = state?.activeLabel;
                          if (day)
                            go(
                              m === "flow" || m === "change"
                                ? "movements"
                                : "outgoing",
                              { all: 1, from: day, to: day },
                            );
                        }}
                        data={chart}
                        margin={{ top: 10, right: 14, bottom: 0, left: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="shade"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor="#2563eb" stopOpacity=".32" />
                            <stop offset="55%" stopColor="#38bdf8" stopOpacity=".12" />
                            <stop
                              offset="100%"
                              stopColor="#38bdf8"
                              stopOpacity=".0"
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          vertical={false}
                          strokeDasharray="3 4"
                          stroke="#e2e8f0"
                        />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(d) =>
                            asDate(d).split(" ").slice(0, 2).join(" ")
                          }
                          minTickGap={26}
                          tickLine={false}
                          axisLine={false}
                          fontSize={11}
                          stroke="#64748b"
                        />
                        <YAxis
                          tickFormatter={(v) =>
                            Math.abs(v) >= 1e6
                              ? (v / 1e6).toFixed(v % 1e6 === 0 ? 0 : 1) + " jt"
                              : v
                          }
                          width={52}
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                          stroke="#64748b"
                        />
                        <Tooltip
                          contentStyle={{
                            background: "#0b1426",
                            border: "1px solid rgba(148, 185, 255, 0.22)",
                            borderRadius: 12,
                            color: "#f8fafc",
                            fontSize: 12.5,
                            boxShadow: "0 14px 36px rgba(4, 12, 32, 0.32)",
                          }}
                          labelStyle={{ color: "#93c5fd", fontWeight: 600, marginBottom: 4 }}
                          itemStyle={{ color: "#ffffff", fontWeight: 600 }}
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
                              stroke={i ? "#94a3b8" : colors[0]}
                              strokeWidth={2.5}
                              fill={i ? "transparent" : "url(#shade)"}
                              dot={chart.length < 3}
                              activeDot={{
                                r: 5,
                                fill: i ? "#64748b" : "#2563eb",
                                stroke: "#ffffff",
                                strokeWidth: 2.5,
                              }}
                              isAnimationActive
                              animationDuration={520}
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
                        <Tooltip
                          contentStyle={{
                            background: "#0b1426",
                            border: "1px solid rgba(148, 185, 255, 0.22)",
                            borderRadius: 10,
                            color: "#f8fafc",
                            fontSize: 12,
                          }}
                          itemStyle={{ color: "#ffffff", fontWeight: 600 }}
                          formatter={(v) => [String(v) + " unit", "Stok"]}
                        />
                        <Pie
                          dataKey="value"
                          data={pie}
                          innerRadius="70%"
                          outerRadius="96%"
                          paddingAngle={3}
                          cornerRadius={4}
                          startAngle={90}
                          endAngle={-270}
                          isAnimationActive
                          animationDuration={500}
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
              )}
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
                      <strong>
                        {finance && r.amount ? rupiah(r.amount) : "—"}
                      </strong>
                    </div>
                  ))}
                  {!data.activity.length && <Empty />}
                </section>
                <section className="panel padded">
                  <h2>Model terlaris</h2>
                  <Bars
                    data={top.slice(0, 6).map((x: Row, i: number) => ({
                      ...x,
                      name: i + 1 + ". " + x.name,
                    }))}
                  />
                </section>
              </div>
              {finance && <Insights />}
              <div className="three">
                {["color", "location", "type"].map((k) => (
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
