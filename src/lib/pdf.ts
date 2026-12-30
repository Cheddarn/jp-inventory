"use client";
import { amountIn, lang, localeOf, t } from "@/lib/i18n";
import type { jsPDF } from "jspdf";
import { daysLeft, rupiah, targetStock } from "./procurement";
import { STOCK_LABEL, stockStatus, type PlanItem, type Report, type StockStatus } from "./types";
import { formatNumber } from "./client";

const BRAND = "#1b5c3d", MINT = "#c6f5b1", INK = "#13251c", SOFT = "#52655a", LINE = "#dbe4dd", TRACK = "#e1e9e3";
const FILL: Record<StockStatus, string> = { IN_STOCK: "#2a8a5c", LOW_STOCK: "#e0940f", OUT_OF_STOCK: "#cf3a2f" };
const TEXT: Record<StockStatus, string> = { IN_STOCK: BRAND, LOW_STOCK: "#8a5200", OUT_OF_STOCK: "#b02a20" };
const CAP = 2.5, M = 14, FOOT = 16;

export interface StockRow { name: string; sku: string; category: string; department: string; quantity: number; minStock: number; unit: string; location: string }
interface Heading { clinicName: string; title: string; scope: string; by: string; file: string }
interface Column { label: string; numeric?: boolean }

async function base64(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(t("The PDF couldn't be prepared. Check your internet, then try again."));
  const bytes = new Uint8Array(await res.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

/** A page with the brand header, plus the few drawing helpers every report shares. */
async function open(h: Heading, landscape: boolean) {
  const [{ jsPDF }, { default: autoTable }, regular, bold, logo] = await Promise.all([
    import("jspdf"), import("jspdf-autotable"), base64("/fonts/regular.ttf"), base64("/fonts/bold.ttf"), base64("/jp-print.png"),
  ]);
  const doc: jsPDF = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true });
  for (const [style, data] of [["normal", regular], ["bold", bold]] as const) {
    doc.addFileToVFS(`${style}.ttf`, data);
    doc.addFont(`${style}.ttf`, "Jakarta", style);
  }
  doc.setProperties({ title: `${h.clinicName}: ${h.title}`, creator: h.clinicName });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const text = (s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: string; align?: "left" | "right" | "center"; max?: number } = {}) => {
    doc.setFont("Jakarta", o.bold ? "bold" : "normal").setFontSize(o.size ?? 9).setTextColor(o.color ?? INK);
    let t = s;
    if (o.max && doc.getTextWidth(t) > o.max) { while (t && doc.getTextWidth(`${t}…`) > o.max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
    doc.text(t, x, y, { align: o.align ?? "left" });
  };
  const bar = (x: number, y: number, w: number, height: number, color: string) => {
    if (w <= 0) return;
    const r = Math.min(height / 2, w / 2);
    doc.setFillColor(color).roundedRect(x, y, w, height, r, r, "F");
  };
  const stamp = new Intl.DateTimeFormat(localeOf(lang()), { dateStyle: "long", timeStyle: "short" }).format(new Date());
  doc.setFillColor(BRAND).rect(0, 0, W, 34, "F");
  doc.addImage(logo, "PNG", M - 3, 5, 24, 24);
  text(h.clinicName, M + 25, 13.5, { size: 10, bold: true, color: MINT });
  text(h.title, M + 25, 21.5, { size: 17, bold: true, color: "#ffffff" });
  text(h.scope, M + 25, 27.5, { size: 8.5, color: "#dcebe0", max: W - M * 2 - 25 });
  const state = { y: 44 };
  /** Starts a new page when the next block wouldn't fit. */
  const need = (height: number) => { if (state.y + height > H - FOOT) { doc.addPage(); state.y = 18; } };
  const section = (title: string, height: number) => { need(height + 9); text(title, M, state.y, { size: 11.5, bold: true }); state.y += 6.5; };
  const finish = () => {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setDrawColor(LINE).setLineWidth(0.2).line(M, H - 11, W - M, H - 11);
      text(t("Made by {name}, {at}", { name: h.by, at: stamp }), M, H - 6.5, { size: 7.5, color: SOFT });
      text(t("Page {n} of {total}", { n: i, total: pages }), W - M, H - 6.5, { size: 7.5, color: SOFT, align: "right" });
    }
    doc.save(`${h.file}.pdf`);
  };
  const table = (columns: Column[], rows: (string | number)[][], statusAt = -1) => {
    autoTable(doc, {
      startY: state.y, margin: { left: M, right: M, bottom: FOOT + 2, top: 16 }, theme: "plain",
      head: [columns.map((c) => c.label)], body: rows.map((r) => r.map((v) => (typeof v === "number" ? formatNumber(v) : v))),
      styles: { font: "Jakarta", fontSize: 7.8, textColor: INK, cellPadding: { top: 1.9, bottom: 1.9, left: 1.6, right: 1.6 }, overflow: "linebreak", lineColor: LINE, lineWidth: { bottom: 0.2 }, valign: "middle" },
      headStyles: { fontStyle: "bold", textColor: "#ffffff", fillColor: BRAND, lineWidth: 0 },
      columnStyles: Object.fromEntries(columns.map((c, i) => [i, { halign: c.numeric ? "right" as const : "left" as const, ...(i === statusAt ? { minCellWidth: 20 } : {}) }])),
      rowPageBreak: "avoid",
      didParseCell: (d) => {
        if (d.section === "head" && columns[d.column.index].numeric) d.cell.styles.halign = "right";
        if (d.section === "body" && d.column.index === statusAt) {
          const s = (Object.keys(STOCK_LABEL) as StockStatus[]).find((k) => t(STOCK_LABEL[k]) === d.cell.raw);
          if (s) { d.cell.styles.textColor = TEXT[s]; d.cell.styles.fontStyle = "bold"; }
        }
      },
    });
  };
  const afterTable = () => { state.y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9; };
  const rowsChart = (title: string, data: { name: string; value: number }[]) => {
    const list = data.filter((d) => d.value > 0).slice(0, 12);
    if (!list.length) return;
    section(title, list.length * 6.5);
    const max = Math.max(...list.map((d) => d.value)), left = M + 44, width = W - M - 14 - left;
    for (const d of list) {
      text(d.name, M, state.y + 3.1, { size: 8.3, max: 41 });
      bar(left, state.y, Math.max(1.5, (d.value / max) * width), 4, FILL.IN_STOCK);
      text(formatNumber(d.value), left + Math.max(1.5, (d.value / max) * width) + 2, state.y + 3.1, { size: 8.3, bold: true });
      state.y += 6.5;
    }
    state.y += 7;
  };
  return { doc, W, H, state, text, bar, need, section, finish, table, afterTable, rowsChart };
}

/** Stock levels as pictures first, then the full list. */
export async function stockPdf(h: Heading, input: StockRow[]) {
  const p = await open(h, false);
  const { doc, W, state, text, bar } = p;
  const rows = input.map((r) => ({ ...r, status: stockStatus(r.quantity, r.minStock) }));
  const count = (s: StockStatus) => rows.filter((r) => r.status === s).length;
  const width = W - M * 2;

  const tiles: [string, number, string][] = [[t("Items"), rows.length, INK], [t("In stock"), count("IN_STOCK"), TEXT.IN_STOCK], [t("Low stock"), count("LOW_STOCK"), TEXT.LOW_STOCK], [t("Out of stock"), count("OUT_OF_STOCK"), TEXT.OUT_OF_STOCK]];
  tiles.forEach(([label, n, color], i) => {
    const x = M + (width / 4) * i;
    text(String(n), x, state.y + 5, { size: 22, bold: true, color });
    text(label, x, state.y + 10.5, { size: 8.5, color: SOFT });
  });
  state.y += 16;
  let x = M;
  for (const s of Object.keys(FILL) as StockStatus[]) {
    const w = (count(s) / Math.max(1, rows.length)) * width;
    if (w > 0) { doc.setFillColor(FILL[s]).rect(x, state.y, Math.max(0.5, w - 0.7), 4.5, "F"); x += w; }
  }
  state.y += 15;

  const levels = rows.filter((r) => r.minStock > 0).sort((a, b) => a.quantity / a.minStock - b.quantity / b.minStock || a.name.localeCompare(b.name)).slice(0, 15);
  if (levels.length) {
    p.section(t("Stock compared with minimum"), levels.length * 6.8 + 10);
    let lx = M;
    for (const s of Object.keys(FILL) as StockStatus[]) { doc.setFillColor(FILL[s]).roundedRect(lx, state.y - 2.2, 2.8, 2.8, 0.6, 0.6, "F"); text(t(STOCK_LABEL[s]), lx + 4, state.y, { size: 7.8, color: SOFT }); lx += 25; }
    doc.setFillColor(INK).rect(lx, state.y - 2.6, 0.7, 3.4, "F"); text(t("Minimum. Lowest {n} shown; a full bar is {x}x the minimum or more.", { n: levels.length, x: CAP }), lx + 2.4, state.y, { size: 7.8, color: SOFT });
    state.y += 5;
    const left = M + 46, w = W - M - 40 - left;
    for (const r of levels) {
      text(r.name, M, state.y + 3.1, { size: 8.3, max: 43 });
      bar(left, state.y, w, 4, TRACK);
      bar(left, state.y, (Math.min(r.quantity / r.minStock, CAP) / CAP) * w, 4, FILL[r.status]);
      doc.setFillColor(INK).rect(left + w / CAP - 0.35, state.y - 0.9, 0.7, 5.8, "F");
      text(`${formatNumber(r.quantity)} ${t("of min. {a}", { a: `${formatNumber(r.minStock)} ${t(r.unit).toLowerCase()}` })}`, W - M, state.y + 3.1, { size: 8, align: "right" });
      state.y += 6.8;
    }
    state.y += 7;
  }
  const categories = new Map<string, number>();
  for (const r of rows) categories.set(r.category, (categories.get(r.category) ?? 0) + 1);
  p.rowsChart(t("Items per category"), [...categories].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value));
  p.section(t("All items"), 22);
  state.y -= 2;
  p.table(
    [{ label: t("Product") }, { label: "SKU" }, { label: t("Category") }, { label: t("Department") }, { label: t("Stock"), numeric: true }, { label: t("Minimum"), numeric: true }, { label: t("Unit") }, { label: t("Status") }, { label: t("Location") }],
    rows.map((r) => [r.name, r.sku, r.category, r.department, r.quantity, r.minStock, t(r.unit), t(STOCK_LABEL[r.status]), r.location]), 7,
  );
  p.finish();
}

/** Any other report: its chart, then its table. */
export async function reportPdf(h: Heading, r: Report) {
  const p = await open(h, r.columns.length > 7);
  const { doc, W, state, text } = p;
  text(`${r.rows.length === 1 ? t("1 record") : t("{n} records", { n: r.rows.length })}${r.truncated ? ` ${t("(newest only, choose a shorter range for all)")}` : ""}`, M, state.y, { size: 9.5, color: SOFT });
  state.y += 9;
  if (r.chart?.data.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.name))) {
    const data = r.chart.data, height = 34, max = Math.max(...data.map((d) => d.value)), slot = Math.min(14, (W - M * 2) / data.length);
    p.section(r.chart.title, height + 14);
    state.y += 2;
    data.forEach((d, i) => {
      const bh = Math.max(0.6, (d.value / max) * height), x = M + slot * i;
      doc.setFillColor(FILL.IN_STOCK).rect(x + slot * 0.15, state.y + height - bh, slot * 0.7, bh, "F");
      text(formatNumber(d.value), x + slot / 2, state.y + height - bh - 1.2, { size: 6.5, align: "center", bold: true });
      if (data.length <= 12 || i % Math.ceil(data.length / 12) === 0) text(`${Number(d.name.slice(8))}/${Number(d.name.slice(5, 7))}`, x + slot / 2, state.y + height + 4, { size: 6.5, color: SOFT, align: "center" });
    });
    doc.setDrawColor(LINE).setLineWidth(0.3).line(M, state.y + height, W - M, state.y + height);
    state.y += height + 13;
  } else if (r.chart) p.rowsChart(r.chart.title, r.chart.data);
  p.need(22);
  p.table(r.columns, r.rows.map((row) => r.columns.map((c) => row[c.key] ?? "")), r.columns.findIndex((c) => c.key === "status"));
  p.finish();
}

export interface PlanLine { item: PlanItem; buy: number }

export interface ShoppingGroup { title: string; lines: PlanLine[] }

/** The list to take shopping: a box to tick, the item, and how much to buy. Nothing else competes with those. */
export async function shoppingListPdf(h: Heading, groups: ShoppingGroup[]) {
  const p = await open(h, false);
  const { doc, W, H, state, text } = p;
  const nameAt = M + 11, nameWidth = W - M * 2 - 11 - 48;
  const total = groups.reduce((n, g) => n + g.lines.length, 0);
  text(total === 1 ? t("1 item to buy") : t("{n} items to buy", { n: total }), M, state.y + 1, { size: 14, bold: true });
  state.y += 13;
  const heading = (title: string) => {
    doc.setFillColor("#e4f2e6").roundedRect(M, state.y - 5.6, W - M * 2, 9, 2, 2, "F");
    text(title, M + 3, state.y + 0.4, { size: 11, bold: true, color: BRAND });
    text(t("To buy"), W - M - 3, state.y + 0.4, { size: 9.5, bold: true, color: BRAND, align: "right" });
    state.y += 10.5;
  };
  for (const g of groups) {
    if (state.y + 24 > H - FOOT) { doc.addPage(); state.y = 20; }
    heading(g.title);
    for (const { item, buy } of g.lines) {
      doc.setFont("Jakarta", "bold").setFontSize(12);
      const name = doc.splitTextToSize(item.name, nameWidth) as string[];
      const height = name.length * 5 + 6;
      if (state.y + height > H - FOOT) { doc.addPage(); state.y = 20; heading(g.title); }
      doc.setDrawColor("#8fa597").setLineWidth(0.35).roundedRect(M + 2, state.y - 3.2, 5, 5, 1, 1, "S");
      name.forEach((l, k) => text(l, nameAt, state.y + 0.6 + k * 5, { size: 12, bold: true }));
      text(t("Stock now: {a}", { a: amountIn(lang(), item.quantity, item.unit) }), nameAt, state.y + 0.6 + name.length * 5 - 0.4, { size: 8.5, color: SOFT });
      text(amountIn(lang(), buy, item.unit), W - M - 3, state.y + 1.4, { size: 15, bold: true, color: BRAND, align: "right" });
      state.y += height - 4;
      doc.setDrawColor(LINE).setLineWidth(0.2).line(M, state.y, W - M, state.y);
      state.y += 6;
    }
    state.y += 3.5;
  }
  p.finish();
}

/** A shopping list grouped by supplier, with what each amount is based on, and room to sign. */
export async function procurementPdf(h: Heading, lines: PlanLine[], cover: number) {
  const p = await open(h, false);
  const { doc, W, H, state, text, bar } = p;
  const GOLD = "#b8903b", BLUE = "#7fb7d6";
  const priced = lines.filter((l) => l.item.price !== null), total = priced.reduce((n, l) => n + l.buy * l.item.price!, 0);
  const count = (s: StockStatus) => lines.filter((l) => l.item.status === s).length;
  const tiles: [string, string, string][] = [
    [t("Items to buy"), String(lines.length), INK], [t("Out of stock"), String(count("OUT_OF_STOCK")), TEXT.OUT_OF_STOCK], [t("Low stock"), String(count("LOW_STOCK")), TEXT.LOW_STOCK],
    [t("Estimated cost"), priced.length ? rupiah(total) : "-", TEXT.IN_STOCK],
  ];
  const at = [0, 0.2, 0.4, 0.62];
  tiles.forEach(([label, value, color], i) => {
    const x = M + (W - M * 2) * at[i];
    text(value, x, state.y + 5, { size: i === 3 ? 17 : 22, bold: true, color });
    text(label, x, state.y + 10.5, { size: 8.5, color: SOFT });
  });
  state.y += 17;
  if (priced.length < lines.length) { text(t("{n} items have no price, so they are not in the estimate.", { n: lines.length - priced.length }), M, state.y, { size: 8.3, color: TEXT.LOW_STOCK }); state.y += 5; }
  state.y += 5;

  const chart = lines.slice(0, 15);
  p.section(t("Stock now and what to buy"), chart.length * 6.8 + 8);
  let x = M;
  for (const [label, color] of [[t("Stock now"), FILL.IN_STOCK], [t("On the way"), BLUE], [t("To buy"), GOLD]] as const) {
    doc.setFillColor(color).roundedRect(x, state.y - 2.2, 2.8, 2.8, 0.6, 0.6, "F");
    text(label, x + 4, state.y, { size: 7.8, color: SOFT }); x += doc.getTextWidth(label) + 10;
  }
  doc.setFillColor(INK).rect(x, state.y - 2.6, 0.7, 3.4, "F"); text(t("Minimum"), x + 2.4, state.y, { size: 7.8, color: SOFT });
  state.y += 5;
  const left = M + 46, w = W - M - 34 - left;
  for (const { item, buy } of chart) {
    const full = Math.max(1, item.quantity + item.incoming + buy, targetStock(item, cover));
    text(item.name, M, state.y + 3.1, { size: 8.3, max: 43 });
    bar(left, state.y, w, 4, TRACK);
    let from = left;
    for (const [n, color] of [[item.quantity, FILL.IN_STOCK], [item.incoming, BLUE], [buy, GOLD]] as const) {
      if (n > 0) { doc.setFillColor(color).rect(from, state.y, Math.max(0.6, (n / full) * w - 0.4), 4, "F"); from += (n / full) * w; }
    }
    if (item.minStock > 0) doc.setFillColor(INK).rect(left + (item.minStock / full) * w - 0.35, state.y - 0.9, 0.7, 5.8, "F");
    text(t("buy {a}", { a: amountIn(lang(), buy, item.unit) }), W - M, state.y + 3.1, { size: 8, bold: true, align: "right" });
    state.y += 6.8;
  }
  state.y += 7;

  const suppliers = [...new Set(lines.map((l) => l.item.supplier))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b));
  for (const supplier of suppliers) {
    const own = lines.filter((l) => l.item.supplier === supplier);
    const sum = own.reduce((n, l) => n + l.buy * (l.item.price ?? 0), 0);
    p.section(supplier || t("No supplier set"), 26);
    if (sum > 0) text(rupiah(sum), W - M, state.y - 6.5, { size: 11.5, bold: true, align: "right" });
    state.y -= 2;
    p.table(
      [{ label: t("Product") }, { label: t("Stock"), numeric: true }, { label: "Min.", numeric: true }, { label: t("Used in 30 days"), numeric: true }, { label: t("Lasts") }, { label: t("To buy"), numeric: true }, { label: t("Unit") }, { label: t("Price"), numeric: true }, { label: t("Subtotal"), numeric: true }],
      own.map(({ item: i, buy }) => {
        const days = daysLeft(i);
        return [`${i.name}\n${i.sku}`, i.quantity, i.minStock, i.used, days === null ? "-" : days === 0 ? t("Out") : t("{n} days", { n: days }), buy, t(i.unit), i.price === null ? "-" : rupiah(i.price), i.price === null ? "-" : rupiah(i.price * buy)];
      }),
    );
    p.afterTable();
  }
  if (state.y + 46 > H - FOOT) { doc.addPage(); state.y = 24; }
  text(t("Total estimate"), M, state.y + 2, { size: 11, bold: true });
  text(priced.length ? rupiah(total) : "-", W - M, state.y + 2, { size: 13, bold: true, color: BRAND, align: "right" });
  state.y += 16;
  [t("Prepared by"), t("Approved by")].forEach((label, i) => {
    const sx = M + i * 100;
    text(label, sx, state.y, { size: 8.5, color: SOFT });
    doc.setDrawColor(INK).setLineWidth(0.25).line(sx, state.y + 22, sx + 70, state.y + 22);
    text(t("Name and date"), sx, state.y + 26.5, { size: 7.5, color: SOFT });
  });
  p.finish();
}
