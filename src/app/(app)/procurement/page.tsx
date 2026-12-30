"use client";
import { Check, Download, Minus, Plus, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Chips, Empty, Loaded, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { PdfButton } from "@/components/pdf-button";
import { Photo } from "@/components/photos";
import { StockBadge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { amount, today, useApi } from "@/lib/client";
import { downloadCsv } from "@/lib/csv";
import { t } from "@/lib/i18n";
import { COVER_DAYS, daysLeft, rupiah, toBuy } from "@/lib/procurement";
import type { Plan, PlanItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Why this item is on the list, in the order a buyer would care about. */
function reasons(i: PlanItem) {
  const days = daysLeft(i);
  return [
    days === null ? t("No usage recorded in 30 days") : days > 0 ? t("Lasts about {n} days", { n: days }) : null,
    i.used > 0 && t("{a} used in 30 days", { a: amount(i.used, i.unit) }),
    i.requested > 0 && t("{a} requested by departments", { a: amount(i.requested, i.unit) }),
    i.incoming > 0 && t("{a} on the way", { a: amount(i.incoming, i.unit) }),
  ].filter(Boolean).join(". ");
}

export default function ProcurementPage() {
  const { me, isAdmin, settings, departments, departmentNames } = useMeta();
  const { data, error, mutate } = useApi<Plan>("/api/procurement");
  const [cover, setCover] = useState<number>(28);
  const [department, setDepartment] = useState("");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [edited, setEdited] = useState<Record<string, number>>({});
  const [skipped, setSkipped] = useState<Set<string>>(new Set());

  const rows = useMemo(() => {
    const rank = { OUT_OF_STOCK: 0, LOW_STOCK: 1, IN_STOCK: 2 };
    return (data?.items ?? []).filter((i) => !department || i.departmentIds.includes(department))
      .map((item) => ({ item, buy: edited[item.id] ?? toBuy(item, cover) }))
      .sort((a, b) => rank[a.item.status] - rank[b.item.status] || (daysLeft(a.item) ?? 9999) - (daysLeft(b.item) ?? 9999) || a.item.name.localeCompare(b.item.name));
  }, [data, department, cover, edited]);
  const lines = rows.filter((r) => r.buy > 0 && !skipped.has(r.item.id));
  const priced = lines.filter((l) => l.item.price !== null);
  const total = priced.reduce((n, l) => n + l.buy * l.item.price!, 0);
  const q = search.trim().toLowerCase();
  const visible = rows.filter((r) => (showAll || r.buy > 0 || r.item.id in edited) && (!q || `${r.item.name} ${r.item.sku} ${r.item.supplier}`.toLowerCase().includes(q)));
  const place = t(departments.find((d) => d.id === department)?.name ?? "All departments");
  const file = `${t("purchase-plan")}-${today()}`;

  return (
    <>
      <PageHeader title={t("Purchase Plan")} description={t("How much to buy, based on usage in the last 30 days, each item's minimum and open requests.")} action={
        <>
          <PdfButton variant="default" disabled={!lines.length} make={(p) => p.procurementPdf({ clinicName: settings.clinicName, title: t("Purchase plan"), scope: `${place}. ${t("Stock for {n} weeks", { n: cover / 7 })}`, by: me.name, file }, lines, cover)} />
          <Button variant="outline" size="sm" disabled={!lines.length} onClick={() => downloadCsv(file, ["Product", "SKU", "Supplier", "Stock", "Minimum", "Used in 30 days", "On the way", "To buy", "Unit", "Price", "Subtotal"].map((x) => t(x)),
            lines.map(({ item: i, buy }) => [i.name, i.sku, i.supplier, i.quantity, i.minStock, i.used, i.incoming, buy, t(i.unit), i.price ?? "", i.price === null ? "" : i.price * buy]))}><Download />CSV</Button>
        </>
      } />
      <Loaded data={data} error={error} retry={mutate} rows={5}>
        {(d) => (
          <div className="grid gap-5">
            <section className="rounded-[28px] bg-brand p-6 text-white shadow-card">
              <p className="text-[15px] text-white/80">{lines.length === 1 ? t("1 item to buy") : t("{n} items to buy", { n: lines.length })}</p>
              <p className="nums mt-1 text-[32px] leading-tight font-bold tracking-tight sm:text-4xl">{priced.length ? rupiah(total) : t("No prices yet")}</p>
              <p className="mt-1 text-sm text-white/80">{priced.length === lines.length ? t("Estimated cost") : t("{n} items have no price, so they are not in the estimate.", { n: lines.length - priced.length })}</p>
            </section>
            {d.truncated && <p className="rounded-xl bg-low-soft px-4 py-3 text-[15px] font-medium text-low">{t("There were more than 5,000 stock movements in 30 days, so usage may be higher than shown.")}</p>}
            <div className="grid gap-3">
              <div>
                <h2 className="mb-1.5 text-[15px] font-medium">{t("Buy enough for")}</h2>
                <Chips label={t("Buy enough for")} value={String(cover)} onChange={(v) => { setCover(Number(v)); setEdited({}); }} options={COVER_DAYS.map((n) => ({ value: String(n), label: t("{n} weeks", { n: n / 7 }) }))} />
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto] [&>select]:bg-card [&>select]:shadow-card">
                <SearchInput value={search} onChange={setSearch} placeholder={t("Search item or supplier")} />
                <Select aria-label={t("Department")} value={department} onChange={(e) => setDepartment(e.target.value)}><option value="">{t("All departments")}</option>{departments.map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</Select>
              </div>
            </div>
            <Card>
              {visible.length === 0 ? <Empty icon={ShoppingCart} title={q ? t("No items match") : t("Nothing to buy")}>{q ? t("Try part of the name.") : t("Stock is enough for this period.")}</Empty> : (
                <ul className="divide-y">
                  {visible.map(({ item: i, buy }) => {
                    const on = buy > 0 && !skipped.has(i.id);
                    const set = (n: number) => { setEdited((e) => ({ ...e, [i.id]: Math.min(1_000_000, Math.max(0, n)) })); setSkipped((s) => { const x = new Set(s); x.delete(i.id); return x; }); };
                    return (
                      <li key={i.id} className="flex flex-wrap items-start gap-x-4 gap-y-3 px-5 py-4 lg:items-center">
                        <button type="button" role="checkbox" aria-checked={on} aria-label={t("Buy {name}", { name: i.name })} disabled={buy === 0} onClick={() => setSkipped((s) => { const x = new Set(s); if (x.has(i.id)) x.delete(i.id); else x.add(i.id); return x; })}
                          className="-m-2 mt-0 grid size-11 shrink-0 place-items-center"><span className={cn("grid size-6 place-items-center rounded-lg transition-colors", on ? "bg-primary text-white" : "bg-[#dfe7e1] text-transparent")}><Check className="size-4" strokeWidth={3} /></span></button>
                        <Link href={`/inventory/${i.id}`} className={cn("flex min-w-0 flex-1 basis-56 items-start gap-3.5", !on && "opacity-55")}>
                          <Photo id={i.photoId} alt="" className="size-13 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2"><span className="line-clamp-2 leading-snug font-semibold">{i.name}</span><StockBadge status={i.status} /></span>
                            <span className="nums mt-0.5 block text-[15px]">{t("{a} in stock, minimum {n}", { a: amount(i.quantity, i.unit), n: i.minStock })}</span>
                            <span className="nums block text-sm text-muted-foreground">{reasons(i)}</span>
                            <span className="block text-sm text-muted-foreground">{[i.supplier, departmentNames(i.departmentIds)].filter(Boolean).join(", ")}</span>
                          </span>
                        </Link>
                        <div className="flex w-full items-center gap-2 lg:w-auto">
                          <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted hover:bg-[#e3eae4]" aria-label={t("Buy fewer {name}", { name: i.name })} onClick={() => set(buy - 1)}><Minus className="size-4" /></button>
                          <input inputMode="numeric" aria-label={t("Amount to buy: {name}", { name: i.name })} value={buy} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")))} onFocus={(e) => e.target.select()} className="nums h-11 w-18 rounded-xl bg-muted text-center text-lg font-bold" />
                          <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted hover:bg-[#e3eae4]" aria-label={t("Buy more {name}", { name: i.name })} onClick={() => set(buy + 1)}><Plus className="size-4" /></button>
                          <span className="hidden text-sm text-muted-foreground sm:block lg:w-14">{t(i.unit).toLowerCase()}</span>
                          <span className="nums ml-auto text-right whitespace-nowrap lg:w-32">
                            {i.price !== null ? <><span className="block font-bold">{rupiah(i.price * buy)}</span><span className="block text-sm text-muted-foreground">{`@ ${rupiah(i.price)}`}</span></>
                              : isAdmin ? <Link href={`/inventory/${i.id}/edit`} className="text-[15px] font-semibold text-primary hover:underline">{t("Add price")}</Link> : <span className="text-sm text-muted-foreground">{t("No price")}</span>}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="border-t p-3 text-center"><Button variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? t("Show only what to buy") : t("Show all items")}</Button></div>
            </Card>
          </div>
        )}
      </Loaded>
    </>
  );
}
