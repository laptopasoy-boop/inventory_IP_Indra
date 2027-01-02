import { useState } from "react";
import {
  FileDown,
  TrendingUp,
  Scale,
  Wallet,
  Package,
  ArrowUpRight,
  Landmark,
  Receipt,
} from "lucide-react";
import { rupiah, type Row } from "../shared/meta";
import { period, periods, statuses } from "../shared/reports";
import {
  Button,
  Failure,
  Loading,
  Range,
  asDate,
  query,
  useRemote,
  useStore,
} from "./lib";

export default function Financial() {
  const { catalog, notify, go } = useStore();
  const [from, to] = period(4);
  const [f, setF] = useState<Row>({ period: periods[4], from, to });
  const [busy, setBusy] = useState(false);
  const { data, error, retry } = useRemote("financial?" + query(f));

  async function downloadFinancial(fullBundle: boolean) {
    setBusy(true);
    try {
      const mod = await import("./download");
      if (fullBundle) {
        await mod.downloadComprehensivePdf(
          { from: f.from, to: f.to },
          catalog,
        );
      } else {
        await mod.downloadFinancialPdf(
          { from: f.from, to: f.to },
          catalog,
          data,
        );
      }
      notify("Laporan PDF berhasil diunduh.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pnl = data?.incomeStatement;
  const bs = data?.balanceSheet;

  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Laporan Keuangan</h1>
          <p>
            Laporan Laba Rugi &amp; Neraca Sederhana berbasis data transaksi dan
            persediaan toko.
          </p>
        </div>
        <div className="tools">
          <Range value={f} change={(p) => setF({ ...f, ...p })} />
          <Button
            variant="outline"
            disabled={busy || !data}
            onClick={() => downloadFinancial(false)}
          >
            <FileDown />
            Unduh Laba Rugi &amp; Neraca (PDF)
          </Button>
          <Button
            variant="primary"
            disabled={busy || !data}
            onClick={() => downloadFinancial(true)}
          >
            <FileDown />
            Unduh Laporan Lengkap (PDF)
          </Button>
        </div>
      </div>

      {error ? (
        <Failure error={error} retry={retry} />
      ) : !data ? (
        <div className="panel skeleton">
          <Loading />
        </div>
      ) : (
        <div className="stack">
          <section className="finSummaryGrid">
            <div className="panel padded finStat">
              <div className="row">
                <span>Pendapatan Bersih</span>
                <Receipt />
              </div>
              <strong>{rupiah(pnl.netSales)}</strong>
              <small>
                {pnl.txCount} transaksi · {pnl.unitsSold} unit terjual
              </small>
            </div>
            <div className="panel padded finStat">
              <div className="row">
                <span>Laba Kotor</span>
                <TrendingUp />
              </div>
              <strong>
                {data.canFinance ? rupiah(pnl.grossProfit) : "—"}
              </strong>
              <small>
                {data.canFinance
                  ? "Margin kotor " + pnl.margin + "%"
                  : "Khusus akses keuangan"}
              </small>
            </div>
            <div className="panel padded finStat">
              <div className="row">
                <span>Kas &amp; Saldo Rekening</span>
                <Wallet />
              </div>
              <strong>{rupiah(bs.cashTotal)}</strong>
              <small>
                Menunggu cair: {rupiah(bs.pendingSettlement)}
              </small>
            </div>
            <div className="panel padded finStat">
              <div className="row">
                <span>Total Aset Usaha</span>
                <Scale />
              </div>
              <strong>{rupiah(bs.totalAssets)}</strong>
              <small>
                Stok {bs.inventoryUnits} unit + Kas + Piutang
              </small>
            </div>
          </section>

          <div className="finTwoCol">
            {/* LAPORAN LABA RUGI */}
            <section className="panel padded finCard">
              <div className="row finCardHead">
                <div>
                  <h2>Laporan Laba Rugi</h2>
                  <small>
                    Periode {f.from ? asDate(f.from) : "Awal"} —{" "}
                    {asDate(bs.asOf)}
                  </small>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => go("sales", { from: f.from, to: f.to })}
                >
                  Rincian <ArrowUpRight />
                </Button>
              </div>
              <table className="finTable">
                <tbody>
                  <tr className="finSection">
                    <td colSpan={2}>Pendapatan Usaha</td>
                  </tr>
                  <tr>
                    <td>Penjualan Kotor ({pnl.unitsSold} unit)</td>
                    <td className="amount">{rupiah(pnl.grossSales)}</td>
                  </tr>
                  <tr>
                    <td>Potongan / Diskon</td>
                    <td className="amount neg">
                      {pnl.discount ? "-" + rupiah(pnl.discount) : rupiah(0)}
                    </td>
                  </tr>
                  <tr>
                    <td>Biaya Tambahan / Layanan</td>
                    <td className="amount">{rupiah(pnl.fees)}</td>
                  </tr>
                  <tr>
                    <td>Retur &amp; Pengembalian Dana ({pnl.customerReturns})</td>
                    <td className="amount neg">
                      {pnl.refund ? "-" + rupiah(pnl.refund) : rupiah(0)}
                    </td>
                  </tr>
                  <tr className="finSubtotal">
                    <td>Pendapatan Bersih</td>
                    <td className="amount">{rupiah(pnl.netSales)}</td>
                  </tr>

                  {data.canFinance && (
                    <>
                      <tr className="finSection">
                        <td colSpan={2}>Harga Pokok &amp; Laba</td>
                      </tr>
                      <tr>
                        <td>Harga Pokok Penjualan (Modal Unit Terjual)</td>
                        <td className="amount neg">
                          {pnl.cogs ? "-" + rupiah(pnl.cogs) : rupiah(0)}
                        </td>
                      </tr>
                      <tr className="finTotal">
                        <td>
                          Laba Kotor Usaha{" "}
                          <span className="finMargin">{pnl.margin}%</span>
                        </td>
                        <td className="amount">{rupiah(pnl.grossProfit)}</td>
                      </tr>
                    </>
                  )}

                  <tr className="finSection">
                    <td colSpan={2}>Ringkasan Arus Kas Periode</td>
                  </tr>
                  <tr>
                    <td>Kas Masuk (Pembayaran &amp; Pelunasan)</td>
                    <td className="amount">{rupiah(pnl.cashIn)}</td>
                  </tr>
                  <tr>
                    <td>Kas Keluar (Refund &amp; Selisih Tukar Tambah)</td>
                    <td className="amount neg">
                      {pnl.cashOut ? "-" + rupiah(pnl.cashOut) : rupiah(0)}
                    </td>
                  </tr>
                  <tr>
                    <td>Pembelian Stok Masuk ({pnl.purchaseUnits} unit)</td>
                    <td className="amount">{rupiah(pnl.purchases)}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* NERACA SEDERHANA */}
            <section className="panel padded finCard">
              <div className="row finCardHead">
                <div>
                  <h2>Neraca Sederhana</h2>
                  <small>Posisi per {asDate(bs.asOf)}</small>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => go("account")}
                >
                  Rekening <ArrowUpRight />
                </Button>
              </div>
              <table className="finTable">
                <tbody>
                  <tr className="finSection">
                    <td colSpan={2}>Aset Lancar</td>
                  </tr>
                  <tr>
                    <td>Kas &amp; Saldo Rekening Bank</td>
                    <td className="amount">{rupiah(bs.cashTotal)}</td>
                  </tr>
                  <tr>
                    <td>Dana Menunggu Cair (Cicilan / Settlement)</td>
                    <td className="amount">{rupiah(bs.pendingSettlement)}</td>
                  </tr>
                  <tr>
                    <td>
                      Piutang Pelanggan ({bs.receivablesCount} invoice)
                    </td>
                    <td className="amount">{rupiah(bs.receivables)}</td>
                  </tr>
                  <tr>
                    <td>Persediaan Stok Siap Jual</td>
                    <td className="amount">{rupiah(bs.inventoryReady)}</td>
                  </tr>
                  <tr>
                    <td>
                      Persediaan Lainnya (Perjalanan / Perbaikan / Inspeksi)
                    </td>
                    <td className="amount">{rupiah(bs.inventoryOther)}</td>
                  </tr>
                  <tr className="finTotal">
                    <td>Total Aset</td>
                    <td className="amount">{rupiah(bs.totalAssets)}</td>
                  </tr>

                  <tr className="finSection">
                    <td colSpan={2}>Ekuitas / Modal Bersih Usaha</td>
                  </tr>
                  <tr>
                    <td>Saldo Awal Kas &amp; Rekening</td>
                    <td className="amount">{rupiah(bs.openingCapital)}</td>
                  </tr>
                  <tr>
                    <td>Akumulasi Laba &amp; Aset Bersih Berjalan</td>
                    <td className="amount">{rupiah(bs.retainedEarnings)}</td>
                  </tr>
                  <tr className="finSubtotal">
                    <td>Total Kewajiban &amp; Ekuitas</td>
                    <td className="amount">{rupiah(bs.totalEquity)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          </div>

          {/* Keuntungan Penjualan per Bulan (Modal vs Harga Jual) */}
          <section className="panel padded">
            <div className="row" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="flex items-center gap-2">
                  <TrendingUp /> Keuntungan Penjualan per Bulan (Modal vs Harga
                  Jual)
                </h2>
                <small>
                  Perbandingan total modal unit terjual dan total harga jual
                  setiap bulan.
                </small>
              </div>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="finTable">
                <thead>
                  <tr>
                    <th>Bulan</th>
                    <th className="amount">Transaksi</th>
                    <th className="amount">Unit Terjual</th>
                    <th className="amount">Total Modal</th>
                    <th className="amount">Total Harga Jual</th>
                    <th className="amount">Keuntungan</th>
                    <th className="amount">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.monthlyProfit || []).length ? (
                    data.monthlyProfit.map((m: Row) => (
                      <tr key={m.month}>
                        <td>
                          <b>{m.month}</b>
                        </td>
                        <td className="amount">{m.txCount}</td>
                        <td className="amount">{m.unitsSold} unit</td>
                        <td className="amount">{rupiah(m.totalCost)}</td>
                        <td className="amount">{rupiah(m.totalSales)}</td>
                        <td className="amount">
                          <b>{rupiah(m.grossProfit)}</b>
                        </td>
                        <td className="amount">
                          <span className="finMargin">{m.margin}%</span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} style={{ textAlign: "center" }}>
                        Belum ada penjualan pada periode terpilih.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Rincian Rekening & Komposisi Aset Persediaan */}
          <div className="finTwoCol">
            <section className="panel padded">
              <div className="row" style={{ marginBottom: 14 }}>
                <h2 className="flex items-center gap-2">
                  <Landmark /> Rincian Saldo Rekening &amp; Kas
                </h2>
              </div>
              <table className="finTable">
                <thead>
                  <tr>
                    <th>Rekening</th>
                    <th className="amount">Menunggu Cair</th>
                    <th className="amount">Saldo Aktif</th>
                  </tr>
                </thead>
                <tbody>
                  {bs.accounts.map((a: Row) => (
                    <tr key={a.id}>
                      <td>{a.name}</td>
                      <td className="amount">{rupiah(a.pending)}</td>
                      <td className="amount">
                        <b>{rupiah(a.balance)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="panel padded">
              <div className="row" style={{ marginBottom: 14 }}>
                <h2 className="flex items-center gap-2">
                  <Package /> Nilai Persediaan per Status
                </h2>
              </div>
              <table className="finTable">
                <thead>
                  <tr>
                    <th>Status Unit</th>
                    <th className="amount">Jumlah</th>
                    <th className="amount">Nilai Modal</th>
                  </tr>
                </thead>
                <tbody>
                  {bs.inventoryBreakdown.map((b: Row) => (
                    <tr key={b.status}>
                      <td>{statuses[b.status] || b.status}</td>
                      <td className="amount">{b.count} unit</td>
                      <td className="amount">
                        <b>{rupiah(b.value)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
