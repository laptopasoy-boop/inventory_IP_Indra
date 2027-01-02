import { api, format, query, type Row } from "./lib";
import {
  fields,
  monetary,
  reportNames,
  labels,
  dateLabel,
  reports,
  statuses,
} from "../shared/reports";
import { rupiah, today } from "../shared/meta";
import { csv } from "../shared/csv";
function file(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function drawShopLogo(pdf: any, c: Row, x: number, y: number, size: number) {
  if (c.shop?.logo) {
    try {
      const fmt = c.shop.logo.includes("image/jpeg")
        ? "JPEG"
        : c.shop.logo.includes("image/webp")
          ? "WEBP"
          : "PNG";
      pdf.addImage(c.shop.logo, fmt, x, y, size, size);
      return;
    } catch {
      // fallback to default icon
    }
  }
  pdf.setFillColor("#2563eb").roundedRect(x, y, size, size, 2.2, 2.2, "F");
  pdf.setDrawColor("#ffffff").setLineWidth(0.55);
  pdf.roundedRect(
    x + size * 0.27,
    y + size * 0.19,
    size * 0.46,
    size * 0.62,
    0.8,
    0.8,
    "S",
  );
}
export async function download(
  kind: string,
  filters: Row,
  mode: string,
  c: Row,
  invoice?: Row,
) {
  if (invoice && mode !== "wa")
    await api("invoice-export", {
      id: invoice.id,
      mode: mode === "preview" ? "pdf" : mode,
    });
  const title = invoice
    ? "Invoice " + invoice.id
    : reports[kind] || reportNames[kind];
  const filename = (invoice?.id || "iStore-" + kind) + "-" + today();
  const records: Row[] = [];
  let stats: Row = {};
  const keys = fields(kind).filter(
    (k) =>
      k !== "profit" ||
      c.user.role === "admin" ||
      c.user.permissions.includes("finance"),
  );
  if (!invoice) {
    for (let page = 1; ; page++) {
      const data = await api(
        "list/" + kind + "?" + query({ ...filters, export: mode, page }),
      );
      if (page === 1) stats = data.stats;
      if (data.stats.revision !== stats.revision)
        throw Error("Data berubah selama ekspor. Silakan ulangi.");
      if (data.stats.count !== stats.count)
        throw Error("Data berubah selama ekspor. Silakan ulangi.");
      records.push(...data.rows);
      if (records.length >= stats.count) break;
      if (!data.rows.length) throw Error("Data tidak lengkap.");
    }
  }
  if (mode === "csv") {
    const rows = records.map((r) =>
      keys.map((k) =>
        r[k] == null
          ? ""
          : typeof r[k] === "number" ||
              ["date", "until", "end", "cancelDate"].includes(k)
            ? r[k]
            : format(c, k, r[k]),
      ),
    );
    file(
      new Blob([csv([keys.map((k) => labels[k] || k), ...rows])], {
        type: "text/csv;charset=utf-8",
      }),
      filename + ".csv",
    );
    return;
  }
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({
    orientation: !invoice && keys.length > 6 ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });
  const width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight();

  if (invoice) {
    // Boutique Apple-retail Kwitansi / Invoice PDF layout
    const statusText = statuses[invoice.status] || invoice.status;
    const statusColors: Record<string, [string, string]> = {
      Paid: ["#dcfce7", "#15803d"],
      Partial: ["#fef3c7", "#b45309"],
      Unpaid: ["#fee2e2", "#b91c1c"],
      Cancelled: ["#f1f5f9", "#475569"],
      Refunded: ["#f3e8ff", "#7e22ce"],
    };
    const [badgeBg, badgeFg] = statusColors[invoice.status] || [
      "#eff6ff",
      "#1d4ed8",
    ];

    // Top royal-blue accent bar
    pdf.setFillColor("#1d4ed8").rect(0, 0, width, 4.5, "F");

    // Brand & Shop Info (left)
    drawShopLogo(pdf, c, 16, 13, 12);
    pdf
      .setTextColor("#0f172a")
      .setFont("helvetica", "bold")
      .setFontSize(16)
      .text(c.shop.name, 32, 19.2, { maxWidth: 95 });
    pdf
      .setTextColor("#64748b")
      .setFont("helvetica", "normal")
      .setFontSize(8.5)
      .text(
        [c.shop.address, c.shop.phone].filter(Boolean).join(" · ") ||
          "Bukti Transaksi Resmi",
        32,
        24.5,
        { maxWidth: 100 },
      );

    // Invoice Title & Status Pill (right)
    pdf
      .setTextColor("#0f172a")
      .setFont("helvetica", "bold")
      .setFontSize(15)
      .text("KWITANSI PEMBAYARAN", width - 16, 18.5, { align: "right" });
    pdf
      .setTextColor("#64748b")
      .setFont("helvetica", "normal")
      .setFontSize(8.5)
      .text(invoice.id, width - 16, 24, { align: "right" });

    // Status pill badge
    const pillW = Math.max(26, pdf.getTextWidth(statusText.toUpperCase()) + 10);
    pdf
      .setFillColor(badgeBg)
      .roundedRect(width - 16 - pillW, 27, pillW, 6.5, 3.2, 3.2, "F");
    pdf
      .setTextColor(badgeFg)
      .setFont("helvetica", "bold")
      .setFontSize(7.5)
      .text(statusText.toUpperCase(), width - 16 - pillW / 2, 31.3, {
        align: "center",
      });

    // Hairline divider
    pdf
      .setDrawColor("#e2e8f0")
      .setLineWidth(0.35)
      .line(16, 38, width - 16, 38);

    // 2-Column Customer & Transaction Metadata Card
    pdf
      .setFillColor("#f8fafc")
      .setDrawColor("#e2e8f0")
      .setLineWidth(0.3)
      .roundedRect(16, 43, width - 32, 26, 3, 3, "FD");

    pdf
      .setTextColor("#64748b")
      .setFont("helvetica", "bold")
      .setFontSize(7.5)
      .text("DITAGIHKAN KEPADA", 21, 49.5);
    pdf
      .setTextColor("#0f172a")
      .setFont("helvetica", "bold")
      .setFontSize(11)
      .text(invoice.customerName || "—", 21, 56);
    pdf
      .setTextColor("#475569")
      .setFont("helvetica", "normal")
      .setFontSize(8.8)
      .text("Telp / WA: " + (invoice.phone || "—"), 21, 62.5);

    pdf
      .setTextColor("#64748b")
      .setFont("helvetica", "bold")
      .setFontSize(7.5)
      .text("DETAIL TRANSAKSI", width / 2 + 6, 49.5);
    pdf
      .setTextColor("#334155")
      .setFont("helvetica", "normal")
      .setFontSize(8.5)
      .text("Tanggal: " + invoice.date, width / 2 + 6, 56);
    pdf.text(
      invoice.due
        ? "Jatuh Tempo: " + invoice.due
        : "Petugas: " + (c.names[invoice.createdBy] || c.user.name),
      width / 2 + 6,
      62.5,
    );

    // Crisp Item Table
    autoTable(pdf, {
      startY: 76,
      margin: { left: 16, right: 16, bottom: 20 },
      head: [["No", "Unit & Spesifikasi", "IMEI", "Garansi s/d", "Harga", "Subtotal"]],
      body: (invoice.items || []).map((it: Row, idx: number) => [
        String(idx + 1),
        (it.label || c.names[it.model] || it.unit) +
          (it.returned ? " (Diretur)" : ""),
        it.imei ? format(c, "imei", it.imei) : "—",
        it.end ? format(c, "end", it.end) : "—",
        rupiah(it.price),
        rupiah(it.net ?? it.price),
      ]),
      theme: "grid",
      styles: {
        fontSize: 8.8,
        cellPadding: 3.4,
        textColor: "#1e293b",
        lineColor: "#e2e8f0",
        lineWidth: 0.25,
        valign: "middle",
      },
      headStyles: {
        fillColor: "#0f2347",
        textColor: "#ffffff",
        fontStyle: "bold",
        fontSize: 8.3,
      },
      alternateRowStyles: { fillColor: "#f8fafc" },
      columnStyles: {
        0: { halign: "center", cellWidth: 10 },
        2: { halign: "center", cellWidth: 24 },
        3: { halign: "center", cellWidth: 28 },
        4: { halign: "right", cellWidth: 32 },
        5: { halign: "right", cellWidth: 32, fontStyle: "bold" },
      },
    });

    // Bottom 2-column section: Left = Notes & Warranty Terms, Right = Totals Breakdown
    let yAfter = (pdf as any).lastAutoTable.finalY + 8;
    if (yAfter > height - 88) {
      pdf.addPage();
      yAfter = 20;
    }

    // Left: Notes & Warranty Box
    const leftW = 86;
    pdf
      .setFillColor("#f8fafc")
      .setDrawColor("#e2e8f0")
      .setLineWidth(0.25)
      .roundedRect(16, yAfter, leftW, 44, 2.5, 2.5, "FD");
    pdf
      .setTextColor("#0f172a")
      .setFont("helvetica", "bold")
      .setFontSize(8.2)
      .text("CATATAN & KETENTUAN GARANSI", 20, yAfter + 6.5);
    pdf
      .setTextColor("#475569")
      .setFont("helvetica", "normal")
      .setFontSize(7.8);
    const notesText = [
      invoice.note ? "Catatan: " + invoice.note : "",
      invoice.trade
        ? "Tukar tambah: " +
          (c.names[invoice.tradeModel] || "HP lama") +
          " (" +
          rupiah(invoice.tradeValue) +
          ")"
        : "",
      "Simpan kwitansi ini sebagai bukti transaksi resmi dan syarat klaim garansi. Garansi berlaku sesuai tanggal pada masing-masing unit.",
    ]
      .filter(Boolean)
      .join("\n\n");
    pdf.text(notesText, 20, yAfter + 12.5, {
      maxWidth: leftW - 8,
      lineHeightFactor: 1.4,
    });

    // Right: Totals Breakdown Table
    const rightX = 16 + leftW + 8;
    const rightW = width - 16 - rightX;
    const totalRows: [string, string, boolean?][] = [
      ["Subtotal", rupiah(invoice.subtotal)],
      ...(invoice.discount
        ? [["Diskon", "-" + rupiah(invoice.discount)] as [string, string]]
        : []),
      ...(invoice.fees
        ? [["Biaya Tambahan", rupiah(invoice.fees)] as [string, string]]
        : []),
      ...(invoice.tradeValue
        ? [["Potongan Tukar Tambah", "-" + rupiah(invoice.tradeValue)] as [string, string]]
        : []),
      ...(invoice.refund
        ? [["Pengembalian (Retur)", "-" + rupiah(invoice.refund)] as [string, string]]
        : []),
      ["Total Tagihan", rupiah(invoice.total), true],
      ["Sudah Dibayar", rupiah(invoice.paid)],
      ["Sisa Tagihan", rupiah(invoice.balance), invoice.balance > 0],
    ];
    let ry = yAfter;
    totalRows.forEach(([lbl, val, hi]) => {
      if (hi) {
        pdf
          .setFillColor(lbl === "Total Tagihan" ? "#0f2347" : "#fef2f2")
          .roundedRect(rightX, ry, rightW, 8.2, 1.8, 1.8, "F");
        pdf
          .setTextColor(lbl === "Total Tagihan" ? "#ffffff" : "#b91c1c")
          .setFont("helvetica", "bold")
          .setFontSize(8.8);
      } else {
        pdf
          .setDrawColor("#e2e8f0")
          .setLineWidth(0.2)
          .line(rightX, ry + 7.2, rightX + rightW, ry + 7.2);
        pdf
          .setTextColor("#475569")
          .setFont("helvetica", "normal")
          .setFontSize(8.4);
      }
      pdf.text(lbl, rightX + 3, ry + 5.4);
      pdf
        .setFont("helvetica", hi ? "bold" : "normal")
        .text(val, rightX + rightW - 3, ry + 5.4, { align: "right" });
      ry += hi ? 9.6 : 7.6;
    });

    // Signature block
    const sigY = Math.max(yAfter + 56, ry + 14);
    if (sigY < height - 28) {
      pdf
        .setTextColor("#64748b")
        .setFont("helvetica", "normal")
        .setFontSize(8.2);
      pdf.text("Penerima / Pelanggan,", 42, sigY, { align: "center" });
      pdf.text("Hormat kami, " + c.shop.name, width - 46, sigY, {
        align: "center",
      });
      pdf
        .setDrawColor("#cbd5e1")
        .setLineWidth(0.3)
        .line(22, sigY + 18, 62, sigY + 18)
        .line(width - 66, sigY + 18, width - 26, sigY + 18);
      pdf
        .setTextColor("#0f172a")
        .setFont("helvetica", "bold")
        .setFontSize(8.2);
      pdf.text(invoice.customerName || "Pelanggan", 42, sigY + 23, {
        align: "center",
      });
      pdf.text(c.names[invoice.createdBy] || c.user.name, width - 46, sigY + 23, {
        align: "center",
      });
    }
  } else {
    const summary = [
      ["Jumlah data", String(stats.count)],
      ...keys
        .filter((k) => monetary.includes(k) && stats[k] != null)
        .map((k) => [labels[k], rupiah(stats[k])]),
    ];
    const pages: string[][] = [];
    const reference = keys.includes("id")
      ? "id"
      : keys.includes("sale")
        ? "sale"
        : keys[0];
    const rest = keys.filter((k) => k !== reference);
    for (let i = 0; i < rest.length; i += 7)
      pages.push([reference, ...rest.slice(i, i + 7)]);
    const top = 46 + 17 * Math.ceil(summary.length / 4);
    for (const [section, cols] of pages.entries()) {
      if (section) pdf.addPage();
      autoTable(pdf, {
        head: [
          cols.map((k) => (k === "date" ? dateLabel(kind) : labels[k] || k)),
        ],
        body: records.map((r) => cols.map((k) => format(c, k, r[k]))),
        margin: { top, left: 13, right: 13, bottom: 18 },
        startY: top,
        theme: "striped",
        styles: {
          fontSize: 8.2,
          cellPadding: 2.6,
          textColor: "#1e293b",
          overflow: "linebreak",
          valign: "middle",
          lineColor: "#e2e8f0",
          lineWidth: 0.15,
        },
        headStyles: {
          fillColor: "#0f2347",
          textColor: "#ffffff",
          fontStyle: "bold",
        },
        alternateRowStyles: { fillColor: "#f8fafc" },
        rowPageBreak: "avoid",
        showHead: "everyPage",
        columnStyles: Object.fromEntries(
          cols.map((k, i) => [
            i,
            {
              halign: monetary.includes(k) ? "right" : "left",
              cellWidth: monetary.includes(k)
                ? 30
                : k.startsWith("imei")
                  ? 31
                  : "auto",
            },
          ]),
        ),
        didDrawPage: () => {
          drawShopLogo(pdf, c, 13, 9.5, 10);
          pdf
            .setTextColor("#0f172a")
            .setFont("helvetica", "bold")
            .setFontSize(14)
            .text(c.shop.name, 26, 14.5, { maxWidth: width - 92 });
          if (c.shop.address || c.shop.phone) {
            pdf
              .setTextColor("#64748b")
              .setFont("helvetica", "normal")
              .setFontSize(7.8)
              .text(
                [c.shop.address, c.shop.phone].filter(Boolean).join(" · "),
                26,
                19.2,
                { maxWidth: width - 92 },
              );
          }
          pdf
            .setTextColor("#64748b")
            .setFont("helvetica", "normal")
            .setFontSize(8)
            .text(
              "Dicetak " + today() + "  /  " + c.user.name,
              width - 13,
              15,
              {
                align: "right",
                maxWidth: 60,
              },
            );
          pdf
            .setDrawColor("#e2e8f0")
            .setLineWidth(0.3)
            .line(13, 22, width - 13, 22);
          pdf
            .setTextColor("#0f172a")
            .setFont("helvetica", "bold")
            .setFontSize(14.5)
            .text(title, 13, 30);
          pdf
            .setTextColor("#475569")
            .setFont("helvetica", "normal")
            .setFontSize(9)
            .text(
              "Periode: " +
                (filters.from || "Awal") +
                "  —  " +
                (filters.to || "Sekarang") +
                "   /   Bagian " +
                (section + 1) +
                " dari " +
                pages.length,
              13,
              37,
            );
          const count = 4,
            w = (width - 26) / count;
          summary.forEach(([key, value], i) => {
            const x = 13 + (i % count) * w,
              y = 42 + 17 * Math.floor(i / count);
            pdf
              .setFillColor("#f1f5f9")
              .setDrawColor("#dbeafe")
              .setLineWidth(0.25)
              .roundedRect(x, y, w - 2.5, 14.5, 2, 2, "FD");
            pdf
              .setTextColor("#64748b")
              .setFontSize(7.8)
              .setFont("helvetica", "normal")
              .text(key, x + 3, y + 5);
            pdf
              .setTextColor("#0f172a")
              .setFontSize(9.8)
              .setFont("helvetica", "bold")
              .text(value, x + 3, y + 11);
          });
        },
      });
    }
  }
  for (let i = 1; i <= pdf.getNumberOfPages(); i++) {
    pdf.setPage(i);
    pdf
      .setDrawColor("#e2e8f0")
      .setLineWidth(0.25)
      .line(13, height - 13.5, width - 13, height - 13.5);
    pdf
      .setFont("helvetica", "normal")
      .setFontSize(8)
      .setTextColor("#64748b")
      .text(c.shop.name + "   ·   " + title, 13, height - 8.5);
    pdf.text("Halaman " + i + " dari " + pdf.getNumberOfPages(), width - 13, height - 8.5, {
      align: "right",
    });
  }
  if (mode === "preview") return URL.createObjectURL(pdf.output("blob"));
  if (mode === "wa" && invoice) {
    const phone = String(invoice.phone)
      .replace(/\D/g, "")
      .replace(/^0/, "62")
      .replace(/^8/, "628");
    if (!/^\d{8,15}$/.test(phone)) throw Error("Nomor WhatsApp tidak valid.");
    if (
      !window.confirm(
        "Kirim bukti pembayaran & kwitansi PDF ke WhatsApp " +
          invoice.customerName +
          " (" +
          invoice.phone +
          ")?",
      )
    )
      return;
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      const r = await fetch(
        "/api/invoice-link/" + invoice.id + "?version=" + invoice.version,
        {
          method: "POST",
          headers: { "x-istore": "1", "content-type": "application/pdf" },
          body: pdf.output("blob"),
        },
      );
      const data = (await r.json()) as Row;
      if (!r.ok) throw Error(data.error || "Gagal membuat tautan.");
      const message = [
        "Halo " + invoice.customerName + ",",
        "Terima kasih sudah berbelanja di *" + c.shop.name + "*.",
        "",
        "No. Kwitansi: *" + invoice.id + "*",
        "Tanggal: " + invoice.date,
        "Total: *" + rupiah(invoice.total) + "*",
        "Dibayar: " + rupiah(invoice.paid),
        invoice.balance
          ? "Sisa tagihan: *" + rupiah(invoice.balance) + "*"
          : "Status: *Lunas*",
        "",
        "Unduh bukti pembayaran (PDF):",
        location.origin + data.path,
      ].join("\n");
      const link =
        "https://wa.me/" + phone + "?text=" + encodeURIComponent(message);
      if (tab) tab.location.replace(link);
      else location.assign(link);
    } catch (e) {
      tab?.close();
      throw e;
    }
    return;
  }
  if (mode === "print") {
    const frame = document.createElement("iframe"),
      url = URL.createObjectURL(pdf.output("blob"));
    frame.style.cssText = "position:fixed;left:-100vw;width:1px;height:1px";
    frame.onload = () => frame.contentWindow?.print();
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 120000);
  } else pdf.save(filename + ".pdf");
}

function drawHeader(
  pdf: any,
  c: Row,
  title: string,
  subtitle: string,
) {
  const width = pdf.internal.pageSize.getWidth();
  pdf.setFillColor("#0b1b38").rect(0, 0, width, 28, "F");
  drawShopLogo(pdf, c, 14, 7, 12);
  pdf
    .setTextColor("#ffffff")
    .setFont("helvetica", "bold")
    .setFontSize(13)
    .text(c.shop.name, 29, 13);
  pdf
    .setTextColor("#93c5fd")
    .setFont("helvetica", "normal")
    .setFontSize(8)
    .text(
      [c.shop.address, c.shop.phone].filter(Boolean).join(" · ") ||
        "Laporan Resmi Usaha",
      29,
      18.5,
      { maxWidth: width - 95 },
    );
  pdf
    .setTextColor("#cbd5e1")
    .setFontSize(8)
    .text("Dicetak " + today() + " · " + c.user.name, width - 14, 13, {
      align: "right",
    });
  pdf
    .setTextColor("#0f172a")
    .setFont("helvetica", "bold")
    .setFontSize(14.5)
    .text(title, 14, 38);
  pdf
    .setTextColor("#475569")
    .setFont("helvetica", "normal")
    .setFontSize(9)
    .text(subtitle, 14, 44);
}

function drawFooters(pdf: any, c: Row, title: string) {
  const width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight();
  const total = pdf.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i);
    pdf
      .setDrawColor("#e2e8f0")
      .setLineWidth(0.25)
      .line(14, height - 13, width - 14, height - 13);
    pdf
      .setFont("helvetica", "normal")
      .setFontSize(8)
      .setTextColor("#64748b")
      .text(c.shop.name + "   ·   " + title, 14, height - 8);
    pdf.text("Halaman " + i + " dari " + total, width - 14, height - 8, {
      align: "right",
    });
  }
}

export async function downloadFinancialPdf(
  filters: Row,
  c: Row,
  existing?: Row,
) {
  const fin =
    existing || (await api("financial?" + query({ from: filters.from, to: filters.to })));
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth();
  const rangeText =
    "Periode: " + (filters.from || "Awal") + " s/d " + (filters.to || today());
  const title = "Laporan Laba Rugi & Neraca Sederhana";
  drawHeader(pdf, c, title, rangeText);

  const pnl = fin.incomeStatement;
  const bs = fin.balanceSheet;

  // KPI summary row
  const kpis: [string, string][] = [
    ["Pendapatan Bersih", rupiah(pnl.netSales)],
    ["Laba Kotor", fin.canFinance ? rupiah(pnl.grossProfit) : "—"],
    ["Kas & Rekening", rupiah(bs.cashTotal)],
    ["Total Aset", rupiah(bs.totalAssets)],
  ];
  const cardW = (width - 28 - 9) / 4;
  kpis.forEach(([label, val], i) => {
    const x = 14 + i * (cardW + 3);
    pdf
      .setFillColor("#f8fafc")
      .setDrawColor("#cbd5e1")
      .setLineWidth(0.25)
      .roundedRect(x, 49, cardW, 16, 2, 2, "FD");
    pdf
      .setFont("helvetica", "normal")
      .setFontSize(7.5)
      .setTextColor("#64748b")
      .text(label, x + 3, 54.5);
    pdf
      .setFont("helvetica", "bold")
      .setFontSize(9.5)
      .setTextColor("#0f172a")
      .text(val, x + 3, 61.5);
  });

  // 1. Laba Rugi
  autoTable(pdf, {
    startY: 71,
    margin: { left: 14, right: 14, bottom: 18 },
    head: [["1. Laporan Laba Rugi (" + (filters.from || "Awal") + " — " + bs.asOf + ")", "Nominal"]],
    body: [
      ["Penjualan Kotor (" + pnl.unitsSold + " unit · " + pnl.txCount + " transaksi)", rupiah(pnl.grossSales)],
      ["Potongan / Diskon", pnl.discount ? "-" + rupiah(pnl.discount) : rupiah(0)],
      ["Biaya Tambahan / Layanan", rupiah(pnl.fees)],
      ["Retur & Pengembalian Dana (" + pnl.customerReturns + ")", pnl.refund ? "-" + rupiah(pnl.refund) : rupiah(0)],
      ["Pendapatan Bersih", rupiah(pnl.netSales)],
      ...(fin.canFinance
        ? [
            ["Harga Pokok Penjualan (Modal Unit Terjual)", pnl.cogs ? "-" + rupiah(pnl.cogs) : rupiah(0)],
            ["Laba Kotor Usaha (Margin " + pnl.margin + "%)", rupiah(pnl.grossProfit)],
          ]
        : []),
      ["Arus Kas Masuk Periode", rupiah(pnl.cashIn)],
      ["Arus Kas Keluar (Refund & Selisih Tukar Tambah)", pnl.cashOut ? "-" + rupiah(pnl.cashOut) : rupiah(0)],
      ["Pembelian Stok Masuk (" + pnl.purchaseUnits + " unit)", rupiah(pnl.purchases)],
    ],
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: "#1e293b", lineColor: "#e2e8f0" },
    headStyles: { fillColor: "#0f2347", textColor: "#ffffff", fontStyle: "bold" },
    columnStyles: { 1: { halign: "right", cellWidth: 46 } },
    didParseCell: (hook: any) => {
      if (hook.section === "body") {
        const text = String(hook.row.raw[0] || "");
        if (text.startsWith("Pendapatan Bersih") || text.startsWith("Laba Kotor Usaha")) {
          hook.cell.styles.fontStyle = "bold";
          hook.cell.styles.fillColor = "#eff6ff";
          hook.cell.styles.textColor = "#0f2347";
        }
      }
    },
  });

  // 2. Neraca Sederhana
  autoTable(pdf, {
    startY: (pdf as any).lastAutoTable.finalY + 8,
    margin: { left: 14, right: 14, bottom: 18 },
    head: [["2. Neraca Sederhana (Posisi per " + bs.asOf + ")", "Nominal"]],
    body: [
      ["Kas & Saldo Rekening Bank", rupiah(bs.cashTotal)],
      ["Dana Menunggu Cair (Cicilan / Settlement)", rupiah(bs.pendingSettlement)],
      ["Piutang Pelanggan (" + bs.receivablesCount + " invoice belum lunas)", rupiah(bs.receivables)],
      ["Persediaan Stok Siap Jual", rupiah(bs.inventoryReady)],
      ["Persediaan Lainnya (Perjalanan / Perbaikan / Inspeksi)", rupiah(bs.inventoryOther)],
      ["Total Aset Usaha", rupiah(bs.totalAssets)],
      ["Saldo Awal Kas & Rekening", rupiah(bs.openingCapital)],
      ["Akumulasi Laba & Aset Bersih Berjalan", rupiah(bs.retainedEarnings)],
      ["Total Kewajiban & Ekuitas", rupiah(bs.totalEquity)],
    ],
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: "#1e293b", lineColor: "#e2e8f0" },
    headStyles: { fillColor: "#0f2347", textColor: "#ffffff", fontStyle: "bold" },
    columnStyles: { 1: { halign: "right", cellWidth: 46 } },
    didParseCell: (hook: any) => {
      if (hook.section === "body") {
        const text = String(hook.row.raw[0] || "");
        if (text.startsWith("Total Aset") || text.startsWith("Total Kewajiban")) {
          hook.cell.styles.fontStyle = "bold";
          hook.cell.styles.fillColor = "#eff6ff";
          hook.cell.styles.textColor = "#0f2347";
        }
      }
    },
  });

  // 3. Rincian Rekening
  if (bs.accounts?.length) {
    autoTable(pdf, {
      startY: (pdf as any).lastAutoTable.finalY + 8,
      margin: { left: 14, right: 14, bottom: 18 },
      head: [["3. Rincian Rekening & Kas", "Menunggu Cair", "Saldo Aktif"]],
      body: bs.accounts.map((a: Row) => [
        a.name,
        rupiah(a.pending),
        rupiah(a.balance),
      ]),
      theme: "striped",
      styles: { fontSize: 8.5, cellPadding: 2.6, textColor: "#1e293b" },
      headStyles: { fillColor: "#1e3a5f", textColor: "#ffffff" },
      columnStyles: { 1: { halign: "right", cellWidth: 40 }, 2: { halign: "right", cellWidth: 40 } },
    });
  }

  drawFooters(pdf, c, title);
  pdf.save("iStore-Laporan-Keuangan-" + (filters.from || "awal") + "-" + (filters.to || today()) + ".pdf");
}

export async function downloadComprehensivePdf(filters: Row, c: Row) {
  const range = { from: filters.from || "", to: filters.to || today() };
  const [fin, salesRes, incomingRes, paymentsRes, returnsRes, unitsRes] =
    await Promise.all([
      api("financial?" + query(range)),
      api("list/sales?" + query({ ...range, size: 100, page: 1, export: "pdf" })),
      api("list/incoming?" + query({ ...range, size: 100, page: 1, export: "pdf" })),
      api("list/payments?" + query({ ...range, size: 100, page: 1, export: "pdf" })),
      api("list/returns?" + query({ ...range, size: 100, page: 1, export: "pdf" })),
      api("list/units?" + query({ size: 100, page: 1, export: "pdf" })),
    ]);

  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth();
  const title = "Laporan Lengkap Bisnis iStore";
  const rangeText = "Periode: " + (range.from || "Awal") + " s/d " + range.to;

  // PAGE 1: Ringkasan, Laba Rugi & Neraca
  drawHeader(pdf, c, title, rangeText);
  const pnl = fin.incomeStatement;
  const bs = fin.balanceSheet;

  const kpis: [string, string][] = [
    ["Pendapatan Bersih", rupiah(pnl.netSales)],
    ["Laba Kotor", fin.canFinance ? rupiah(pnl.grossProfit) : "—"],
    ["Kas & Rekening", rupiah(bs.cashTotal)],
    ["Total Aset", rupiah(bs.totalAssets)],
  ];
  const cardW = (width - 28 - 9) / 4;
  kpis.forEach(([label, val], i) => {
    const x = 14 + i * (cardW + 3);
    pdf
      .setFillColor("#f8fafc")
      .setDrawColor("#cbd5e1")
      .setLineWidth(0.25)
      .roundedRect(x, 49, cardW, 16, 2, 2, "FD");
    pdf
      .setFont("helvetica", "normal")
      .setFontSize(7.5)
      .setTextColor("#64748b")
      .text(label, x + 3, 54.5);
    pdf
      .setFont("helvetica", "bold")
      .setFontSize(9.5)
      .setTextColor("#0f172a")
      .text(val, x + 3, 61.5);
  });

  autoTable(pdf, {
    startY: 70,
    margin: { left: 14, right: 14, bottom: 18 },
    head: [["Sub 1 · Laporan Laba Rugi", "Nominal"]],
    body: [
      ["Penjualan Kotor (" + pnl.unitsSold + " unit)", rupiah(pnl.grossSales)],
      ["Diskon & Retur", "-" + rupiah((pnl.discount || 0) + (pnl.refund || 0))],
      ["Biaya Tambahan", rupiah(pnl.fees)],
      ["Pendapatan Bersih", rupiah(pnl.netSales)],
      ...(fin.canFinance
        ? [
            ["Harga Pokok Penjualan (HPP)", "-" + rupiah(pnl.cogs)],
            ["Laba Kotor (" + pnl.margin + "%)", rupiah(pnl.grossProfit)],
          ]
        : []),
    ],
    theme: "grid",
    styles: { fontSize: 8.2, cellPadding: 2.5, textColor: "#1e293b", lineColor: "#e2e8f0" },
    headStyles: { fillColor: "#0f2347", textColor: "#ffffff" },
    columnStyles: { 1: { halign: "right", cellWidth: 44 } },
    didParseCell: (h: any) => {
      if (h.section === "body" && /^(Pendapatan Bersih|Laba Kotor)/.test(String(h.row.raw[0]))) {
        h.cell.styles.fontStyle = "bold";
        h.cell.styles.fillColor = "#eff6ff";
      }
    },
  });

  autoTable(pdf, {
    startY: (pdf as any).lastAutoTable.finalY + 7,
    margin: { left: 14, right: 14, bottom: 18 },
    head: [["Sub 2 · Neraca Sederhana (per " + bs.asOf + ")", "Nominal"]],
    body: [
      ["Kas & Saldo Rekening", rupiah(bs.cashTotal)],
      ["Dana Menunggu Cair", rupiah(bs.pendingSettlement)],
      ["Piutang Pelanggan (" + bs.receivablesCount + " invoice)", rupiah(bs.receivables)],
      ["Persediaan Stok (" + bs.inventoryUnits + " unit)", rupiah(bs.inventoryTotal)],
      ["Total Aset", rupiah(bs.totalAssets)],
      ["Modal Awal Kas & Rekening", rupiah(bs.openingCapital)],
      ["Akumulasi Laba & Aset Bersih", rupiah(bs.retainedEarnings)],
      ["Total Kewajiban & Ekuitas", rupiah(bs.totalEquity)],
    ],
    theme: "grid",
    styles: { fontSize: 8.2, cellPadding: 2.5, textColor: "#1e293b", lineColor: "#e2e8f0" },
    headStyles: { fillColor: "#0f2347", textColor: "#ffffff" },
    columnStyles: { 1: { halign: "right", cellWidth: 44 } },
    didParseCell: (h: any) => {
      if (h.section === "body" && /^Total /.test(String(h.row.raw[0]))) {
        h.cell.styles.fontStyle = "bold";
        h.cell.styles.fillColor = "#eff6ff";
      }
    },
  });

  // Helper to add sub-sections cleanly
  const addSection = (
    heading: string,
    cols: string[],
    rows: Row[],
    kind: string,
  ) => {
    pdf.addPage();
    drawHeader(pdf, c, heading, rangeText + " · " + rows.length + " data");
    autoTable(pdf, {
      startY: 50,
      margin: { left: 14, right: 14, bottom: 18 },
      head: [cols.map((k) => (k === "date" ? dateLabel(kind) : labels[k] || k))],
      body: rows.length
        ? rows.map((r) => cols.map((k) => format(c, k, r[k])))
        : [[{ content: "Tidak ada transaksi pada periode ini.", colSpan: cols.length, styles: { halign: "center", textColor: "#64748b" } }]],
      theme: "striped",
      styles: { fontSize: 7.8, cellPadding: 2.3, textColor: "#1e293b", overflow: "linebreak" },
      headStyles: { fillColor: "#0f2347", textColor: "#ffffff" },
      alternateRowStyles: { fillColor: "#f8fafc" },
      columnStyles: Object.fromEntries(
        cols.map((k, i) => [i, { halign: monetary.includes(k) ? "right" : "left" }]),
      ),
    });
  };

  addSection(
    "Sub 3 · Penjualan & Barang Keluar",
    fin.canFinance
      ? ["date", "id", "customerName", "quantity", "total", "paid", "balance", "profit", "status"]
      : ["date", "id", "customerName", "quantity", "total", "paid", "balance", "status"],
    salesRes.rows || [],
    "sales",
  );
  addSection(
    "Sub 4 · Penerimaan Barang (Barang Masuk)",
    ["date", "id", "supplier", "quantity", "amount", "status", "note"],
    incomingRes.rows || [],
    "incoming",
  );
  addSection(
    "Sub 5 · Pembayaran & Pencairan",
    ["date", "sale", "customerName", "method", "account", "amount", "status"],
    paymentsRes.rows || [],
    "payments",
  );
  addSection(
    "Sub 6 · Retur Pelanggan & Supplier",
    ["date", "direction", "model", "imei", "customerName", "refund", "status"],
    returnsRes.rows || [],
    "returns",
  );
  addSection(
    "Sub 7 · Daftar Stok Unit Aktif",
    ["date", "model", "capacity", "color", "imei", "cost", "recommended", "status"],
    unitsRes.rows || [],
    "units",
  );

  drawFooters(pdf, c, title);
  pdf.save("iStore-Laporan-Lengkap-" + (range.from || "awal") + "-" + range.to + ".pdf");
}
