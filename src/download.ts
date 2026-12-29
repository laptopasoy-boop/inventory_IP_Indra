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
export async function download(
  kind: string,
  filters: Row,
  mode: string,
  c: Row,
  invoice?: Row,
) {
  if (invoice && mode !== "wa")
    await api("invoice-export", { id: invoice.id, mode });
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
  const summary = invoice
    ? [
        ["Total", rupiah(invoice.total)],
        ["Dibayar", rupiah(invoice.paid)],
        ["Sisa", rupiah(invoice.balance)],
      ]
    : [
        ["Jumlah data", String(stats.count)],
        ...keys
          .filter((k) => monetary.includes(k) && stats[k] != null)
          .map((k) => [labels[k], rupiah(stats[k])]),
      ];
  const pages: string[][] = [];
  if (invoice) pages.push(["model", "imei", "end", "price", "net"]);
  else {
    const reference = keys.includes("id")
      ? "id"
      : keys.includes("sale")
        ? "sale"
        : keys[0];
    const rest = keys.filter((k) => k !== reference);
    for (let i = 0; i < rest.length; i += 7)
      pages.push([reference, ...rest.slice(i, i + 7)]);
  }
  const top = invoice ? 99 : 46 + 17 * Math.ceil(summary.length / 4);
  for (const [section, cols] of pages.entries()) {
    if (section) pdf.addPage();
    const rows: Row[] = invoice ? invoice.items : records;
    autoTable(pdf, {
      head: [
        cols.map((k) => (k === "date" ? dateLabel(kind) : labels[k] || k)),
      ],
      body: rows.map((r) =>
        cols.map((k) =>
          invoice && k === "model"
            ? r.label + (r.returned ? " (Retur)" : "")
            : format(c, k, r[k]),
        ),
      ),
      margin: { top, left: 13, right: 13, bottom: 18 },
      startY: top,
      theme: "striped",
      styles: {
        fontSize: 8,
        cellPadding: 2.4,
        textColor: "#23342f",
        overflow: "linebreak",
        valign: "middle",
      },
      headStyles: { fillColor: "#155a48", textColor: "#ffffff" },
      alternateRowStyles: { fillColor: "#f1f6f4" },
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
        pdf.setFillColor("#007956").roundedRect(13, 10, 9, 9, 2, 2, "F");
        pdf.setDrawColor("#ffffff").setLineWidth(0.48);
        for (let n = 0; n < 3; n++)
          pdf
            .line(15, 13 + n * 1.5, 17.5, 14.3 + n * 1.5)
            .line(17.5, 14.3 + n * 1.5, 20, 13 + n * 1.5);
        pdf
          .setTextColor("#142c25")
          .setFont("helvetica", "bold")
          .setFontSize(14)
          .text(c.shop.name, 25, 16, { maxWidth: width - 92 });
        pdf
          .setFont("helvetica", "normal")
          .setFontSize(8)
          .text("Dicetak " + today() + "  /  " + c.user.name, width - 13, 15, {
            align: "right",
            maxWidth: 60,
          });
        pdf.setFont("helvetica", "bold").setFontSize(15).text(title, 13, 29);
        pdf.setFont("helvetica", "normal").setFontSize(9);
        if (invoice) {
          pdf.text(
            invoice.date +
              "   /   " +
              (statuses[invoice.status] || invoice.status) +
              "   /   " +
              invoice.customerName +
              "   " +
              invoice.phone,
            13,
            37,
            { maxWidth: width - 26 },
          );
          pdf.text(
            [c.shop.address, c.shop.phone].filter(Boolean).join("   ·   "),
            13,
            49,
            { maxWidth: width - 26 },
          );
          if (invoice.trade)
            pdf.text(
              "Tukar tambah   " +
                (c.names[invoice.tradeModel] || "HP lama") +
                "   /   " +
                rupiah(invoice.tradeValue) +
                "   /   Dibayar toko " +
                rupiah(invoice.payout),
              13,
              70,
              { maxWidth: width - 26 },
            );
          pdf.text(
            "Subtotal " +
              rupiah(invoice.subtotal) +
              "    Diskon " +
              rupiah(invoice.discount) +
              "    Biaya " +
              rupiah(invoice.fees) +
              "    Refund " +
              rupiah(invoice.refund),
            13,
            62,
          );
        } else
          pdf.text(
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
        const count = invoice ? 3 : 4,
          w = (width - 26) / count;
        summary.forEach(([key, value], i) => {
          const x = 13 + (i % count) * w,
            y = (invoice ? 78 : 42) + 17 * Math.floor(i / count);
          pdf
            .setFillColor("#edf5f1")
            .roundedRect(x, y, w - 2, 15, 1.6, 1.6, "F");
          pdf
            .setTextColor("#51635e")
            .setFontSize(8)
            .setFont("helvetica", "normal")
            .text(key, x + 3, y + 5);
          pdf
            .setTextColor("#142c25")
            .setFontSize(10)
            .setFont("helvetica", "bold")
            .text(value, x + 3, y + 11);
        });
      },
    });
  }
  for (let i = 1; i <= pdf.getNumberOfPages(); i++) {
    pdf.setPage(i);
    pdf
      .setFont("helvetica", "normal")
      .setFontSize(8)
      .setTextColor("#536b62")
      .text("iStore   /   " + title, 13, height - 9);
    pdf.text(i + " / " + pdf.getNumberOfPages(), width - 13, height - 9, {
      align: "right",
    });
  }
  if (mode === "wa" && invoice) {
    const phone = String(invoice.phone)
      .replace(/\D/g, "")
      .replace(/^0/, "62")
      .replace(/^8/, "628");
    if (!/^\d{8,15}$/.test(phone)) throw Error("Nomor WhatsApp tidak valid.");
    if (
      !window.confirm(
        "Siapkan pesan untuk " +
          invoice.customerName +
          "? Siapa pun dengan tautan dapat mengunduh PDF selama 7 hari atau sampai invoice berubah. Periksa penerima sebelum menekan Kirim.",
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
      const data = await r.json() as Row;
      if (!r.ok) throw Error(data.error || "Gagal membuat tautan.");
      const message = [
        "Halo " +
          invoice.customerName +
          ", terima kasih sudah berbelanja di " +
          c.shop.name +
          ".",
        "Invoice " + invoice.id + " · " + invoice.date,
        "Total " + rupiah(invoice.total) + " · Dibayar " + rupiah(invoice.paid),
        invoice.balance
          ? "Sisa pembayaran " + rupiah(invoice.balance)
          : "Pembayaran lunas.",
        "Unduh invoice PDF (berlaku 7 hari):",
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
