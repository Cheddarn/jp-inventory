"use client";
import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { ReportChart } from "@/components/charts";
import { DataTable, Empty, Loaded, PageHeader } from "@/components/common";
import { StockLevels } from "@/components/levels";
import { useMeta } from "@/components/meta";
import { PdfButton } from "@/components/pdf-button";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { formatDate, formatDateTime, formatNumber, today, useApi } from "@/lib/client";
import { REPORT_LABEL, REPORT_TYPES, stockStatus, type Report, type ReportType } from "@/lib/types";

const DATED: ReportType[] = ["movements", "usage", "requests", "activity"];
const PAGE = 50;
const stockRows = (r: Report) => r.rows.map((x) => ({ name: String(x.name), sku: String(x.sku), category: String(x.category), department: String(x.department), quantity: Number(x.quantity), minStock: Number(x.min), unit: String(x.unit), location: String(x.location) }));
const daysAgo = (n: number) => new Intl.DateTimeFormat("en-CA").format(new Date(Date.now() - n * 86_400_000));

function exportCsv(r: Report, name: string) {
  const cell = (v: string | number) => {
    // A leading = + - @ in text would run as a formula when the file is opened in Excel.
    const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const lines = [r.columns.map((c) => cell(c.label)), ...r.rows.map((row) => r.columns.map((c) => cell(row[c.key] ?? "")))];
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.map((l) => l.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function ReportsPage() {
  const { me, isAdmin, departments, categories, settings } = useMeta();
  const [type, setType] = useState<ReportType>("inventory");
  const [from, setFrom] = useState(() => daysAgo(29));
  const [to, setTo] = useState(today);
  const [department, setDepartment] = useState("");
  const [category, setCategory] = useState("");
  const [all, setAll] = useState(false);
  const dated = DATED.includes(type);
  const valid = Boolean(from && to && from <= to);
  const { data, error, mutate, isValidating } = useApi<Report>(valid ? `/api/reports?${new URLSearchParams({ type, from, to, department, category: type === "activity" ? "" : category })}` : null);
  const report = data?.type === type ? data : undefined;
  const scope = [dated && `${formatDate(from || today())} to ${formatDate(to || today())}`, departments.find((d) => d.id === department)?.name ?? "All departments", categories.find((c) => c.id === category)?.name].filter(Boolean).join(", ");
  const file = `${type}-${dated ? `${from}-to-${to}` : today()}`;
  const heading = { clinicName: settings.clinicName, title: `${REPORT_LABEL[type]} report`, scope, by: me.name, file };
  const levels = report && !dated ? stockRows(report).filter((r) => r.minStock > 0).sort((a, b) => a.quantity / a.minStock - b.quantity / b.minStock).slice(0, 12).map((r) => ({ ...r, status: stockStatus(r.quantity, r.minStock) })) : [];
  return (
    <>
      <PageHeader title="Reports" action={
        <>
          <PdfButton variant="default" disabled={!report?.rows.length} make={(p) => (dated ? p.reportPdf(heading, report!) : p.stockPdf(heading, stockRows(report!)))} />
          <Button variant="outline" size="sm" disabled={!report?.rows.length} onClick={() => exportCsv(report!, file)}><Download />CSV</Button>
          <Button variant="outline" size="sm" disabled={!report?.rows.length} onClick={() => { flushSync(() => setAll(true)); window.print(); }}><Printer />Print</Button>
        </>
      } />
      <Card className="mb-5 grid grid-cols-2 gap-4 p-4 sm:p-5 lg:grid-cols-5 print:hidden">
        <Field label="Report" className="col-span-2 lg:col-span-1">{(p) => <Select {...p} value={type} onChange={(e) => { setType(e.target.value as ReportType); setAll(false); }}>{REPORT_TYPES.filter((t) => isAdmin || t !== "activity").map((t) => <option key={t} value={t}>{REPORT_LABEL[t]}</option>)}</Select>}</Field>
        {dated && <Field label="From">{(p) => <Input {...p} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />}</Field>}
        {dated && <Field label="To">{(p) => <Input {...p} type="date" value={to} min={from} max={today()} onChange={(e) => setTo(e.target.value)} />}</Field>}
        <Field label="Department">{(p) => <Select {...p} value={department} onChange={(e) => setDepartment(e.target.value)}><option value="">All</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>}</Field>
        {type !== "activity" && <Field label="Category">{(p) => <Select {...p} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>}
      </Card>
      <div className="mb-4 hidden print:block"><p className="text-lg font-bold">{settings.clinicName}: {REPORT_LABEL[type]}</p><p className="text-sm">{scope}. Printed {formatDateTime(new Date().toISOString())}</p></div>
      {!valid ? <Card><Empty title="Choose a valid date range">The start date must come before the end date.</Empty></Card> : (
        <Loaded data={report} error={error} retry={mutate} isEmpty={(r) => r.rows.length === 0} empty={<Card><Empty title="Nothing to report">No records match these filters.</Empty></Card>}>
          {(r) => (
            <div className="grid gap-5" aria-busy={isValidating}>
              {r.truncated && <p className="rounded-xl bg-low-soft px-4 py-3 text-[15px] font-medium text-low">This range has more than 5,000 records, so only the newest 5,000 are included. Choose a shorter range for a complete report.</p>}
              {levels.length > 0 && <Card className="print:hidden"><CardHeader title="Stock compared with minimum" /><div className="px-5 pt-1 pb-5"><StockLevels rows={levels} /></div></Card>}
              {r.chart && <Card className="print:hidden"><CardHeader title={r.chart.title} /><div className="px-4 pt-1 pb-4 sm:px-5"><ReportChart chart={r.chart} /></div></Card>}
              <Card className="print:border-0">
                <CardHeader title={`${formatNumber(r.rows.length)} ${r.rows.length === 1 ? "record" : "records"}`} className="print:hidden" />
                <DataTable rows={all ? r.rows : r.rows.slice(0, PAGE)} rowKey={(_, i) => String(i)}
                  title={(row) => row[r.columns.some((c) => c.key === "name") ? "name" : r.columns.some((c) => c.key === "item") ? "item" : "description"]}
                  mobile={r.columns.filter((c) => !["name", "item", "description"].includes(c.key)).map((c) => c.label)}
                  columns={r.columns.map((c) => ({ label: c.label, numeric: c.numeric, className: ["sku", "status", "code", "at"].includes(c.key) ? "whitespace-nowrap" : undefined, cell: (row: Report["rows"][number]) => { const v = row[c.key]; return typeof v === "number" ? formatNumber(v) : v; } }))} />
                {!all && r.rows.length > PAGE && <div className="border-t p-3 text-center print:hidden"><Button variant="ghost" onClick={() => setAll(true)}>Show all {formatNumber(r.rows.length)}</Button></div>}
              </Card>
            </div>
          )}
        </Loaded>
      )}
    </>
  );
}
