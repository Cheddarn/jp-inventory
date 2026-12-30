"use client";
import { Check, ChevronDown, Download, Minus, Plus, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Chips, Empty, Loaded, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { PdfButton } from "@/components/pdf-button";
import { Photo } from "@/components/photos";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { amount, formatNumber, today, useApi } from "@/lib/client";
import { downloadCsv } from "@/lib/csv";
import { t } from "@/lib/i18n";
import type { PlanLine } from "@/lib/pdf";
import { COVER_DAYS, daysLeft, rupiah, toBuy } from "@/lib/procurement";
import type { Plan, PlanItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Why this amount. Shown only when someone opens the item. */
function reasons(i: PlanItem) {
  const days = daysLeft(i);
  return [
    t("{a} in stock, minimum {n}", { a: amount(i.quantity, i.unit), n: i.minStock }),
    days === null ? t("No usage recorded in 30 days") : days > 0 ? t("Lasts about {n} days", { n: days }) : null,
    i.used > 0 && t("{a} used in 30 days", { a: amount(i.used, i.unit) }),
    i.requested > 0 && t("{a} requested by departments", { a: amount(i.requested, i.unit) }),
    i.incoming > 0 && t("{a} on the way", { a: amount(i.incoming, i.unit) }),
  ].filter((x) => typeof x === "string");
}

export default function ProcurementPage() {
  const { me, settings, departments } = useMeta();
  const { data, error, mutate } = useApi<Plan>("/api/procurement");
  const [cover, setCover] = useState<number>(28);
  const [department, setDepartment] = useState("");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [edited, setEdited] = useState<Record<string, number>>({});
  const [skipped, setSkipped] = useState<Set<string>>(new Set());

  const all = useMemo(() => {
    const rank = { OUT_OF_STOCK: 0, LOW_STOCK: 1, IN_STOCK: 2 };
    return (data?.items ?? []).map((item) => ({ item, buy: edited[item.id] ?? toBuy(item, cover) }))
      .sort((a, b) => rank[a.item.status] - rank[b.item.status] || (daysLeft(a.item) ?? 9999) - (daysLeft(b.item) ?? 9999) || a.item.name.localeCompare(b.item.name));
  }, [data, cover, edited]);
  const chosen = (l: PlanLine) => l.buy > 0 && !skipped.has(l.item.id);
  const rows = all.filter((l) => !department || l.item.departmentIds.includes(department));
  const lines = rows.filter(chosen);
  const total = lines.reduce((n, l) => n + l.buy * (l.item.price ?? 0), 0);
  const unpriced = lines.filter((l) => l.item.price === null).length;
  const q = search.trim().toLowerCase();
  const visible = rows.filter((l) => (showAll || l.buy > 0 || l.item.id in edited) && (!q || `${l.item.name} ${l.item.sku}`.toLowerCase().includes(q)));

  /** One block per department, then what departments share. */
  const group = (list: PlanLine[]) => [
    ...departments.map((d) => ({ title: t(d.name), lines: list.filter((l) => l.item.departmentIds.length === 1 && l.item.departmentIds[0] === d.id) })),
    { title: t("Shared by departments"), lines: list.filter((l) => l.item.departmentIds.length > 1) },
  ].filter((g) => g.lines.length > 0);

  const place = t(departments.find((d) => d.id === department)?.name ?? "All departments");
  const heading = (title: string, name: string) => ({ clinicName: settings.clinicName, title, scope: `${place}. ${t("Stock for {n} weeks", { n: cover / 7 })}`, by: me.name, file: `${name}-${today()}` });
  const set = (id: string, n: number) => {
    setEdited((e) => ({ ...e, [id]: Math.min(1_000_000, Math.max(0, n)) }));
    setSkipped((s) => { const x = new Set(s); x.delete(id); return x; });
  };
  const toggle = (id: string) => setSkipped((s) => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x; });

  return (
    <>
      <PageHeader title={t("Purchase Plan")} description={t("What to buy and how much. Tap an item to change the amount or see why.")}
        action={<PdfButton variant="default" disabled={!lines.length} make={(p) => p.shoppingListPdf(heading(t("Shopping list"), t("shopping-list")), group(lines))} />} />
      <Loaded data={data} error={error} retry={mutate} rows={5}>
        {(d) => (
          <div className="grid max-w-3xl gap-6">
            <div className="grid gap-4">
              <Chips label={t("Department")} value={department} onChange={setDepartment} options={[
                { value: "", label: t("All"), count: all.filter(chosen).length },
                ...departments.map((x) => ({ value: x.id, label: t(x.name), count: all.filter((l) => chosen(l) && l.item.departmentIds.includes(x.id)).length })),
              ]} />
              <div>
                <h2 className="mb-1.5 text-[15px] font-medium">{t("Buy enough for")}</h2>
                <Chips label={t("Buy enough for")} value={String(cover)} onChange={(v) => { setCover(Number(v)); setEdited({}); }} options={COVER_DAYS.map((n) => ({ value: String(n), label: t("{n} weeks", { n: n / 7 }) }))} />
              </div>
              {all.length > 12 && <SearchInput value={search} onChange={setSearch} placeholder={t("Search name or SKU")} />}
            </div>
            {d.truncated && <p className="rounded-xl bg-low-soft px-4 py-3 text-[15px] font-medium text-low">{t("There were more than 5,000 stock movements in 30 days, so usage may be higher than shown.")}</p>}

            {visible.length === 0 && <Card><Empty icon={ShoppingCart} title={q ? t("No items match") : t("Nothing to buy")}>{q ? t("Try part of the name.") : t("Stock is enough for this period.")}</Empty></Card>}
            {group(visible).map((g) => (
              <section key={g.title}>
                <h2 className="mb-3 text-lg font-bold tracking-tight">{g.title}</h2>
                <Card className="overflow-hidden"><ul className="divide-y">{g.lines.map((l) => (
                  <Row key={l.item.id} line={l} on={chosen(l)} open={open === l.item.id} onOpen={() => setOpen(open === l.item.id ? null : l.item.id)} onToggle={() => toggle(l.item.id)} onSet={(n) => set(l.item.id, n)} />
                ))}</ul></Card>
              </section>
            ))}
            <div className="text-center"><Button variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? t("Show only what to buy") : t("Show all items")}</Button></div>

            {lines.length > 0 && (
              <Card className="grid gap-3 p-5">
                <h2 className="font-bold">{t("More exports")}</h2>
                <p className="text-[15px] text-muted-foreground">{[total > 0 && t("Estimated cost {price}", { price: rupiah(total) }), unpriced > 0 && t("{n} items have no price, so they are not in the estimate.", { n: unpriced })].filter(Boolean).join(". ")}</p>
                <div className="flex flex-wrap gap-2">
                  <PdfButton label={t("PDF with costs and details")} make={(p) => p.procurementPdf(heading(t("Purchase plan"), t("purchase-plan")), lines, cover)} />
                  <Button variant="outline" size="sm" onClick={() => downloadCsv(`${t("purchase-plan")}-${today()}`, ["Product", "To buy", "Unit", "Department", "Stock", "Minimum", "Used in 30 days", "On the way", "SKU", "Supplier", "Price", "Subtotal"].map((x) => t(x)),
                    group(lines).flatMap((g) => g.lines.map(({ item: i, buy }) => [i.name, buy, t(i.unit), g.title, i.quantity, i.minStock, i.used, i.incoming, i.sku, i.supplier, i.price ?? "", i.price === null ? "" : i.price * buy])))}><Download />CSV</Button>
                </div>
              </Card>
            )}
          </div>
        )}
      </Loaded>
    </>
  );
}

/** Name on the left, amount on the right. Everything else waits until the row is opened. */
function Row({ line: { item: i, buy }, on, open, onOpen, onToggle, onSet }: { line: PlanLine; on: boolean; open: boolean; onOpen: () => void; onToggle: () => void; onSet: (n: number) => void }) {
  const { isAdmin } = useMeta();
  const step = "grid size-12 shrink-0 place-items-center rounded-xl bg-muted hover:bg-[#e3eae4]";
  return (
    <li>
      <div className="flex items-center pl-2">
        <button type="button" role="checkbox" aria-checked={on} aria-label={t("Buy {name}", { name: i.name })} disabled={buy === 0} onClick={onToggle} className="grid size-12 shrink-0 place-items-center">
          <span className={cn("grid size-6 place-items-center rounded-lg transition-colors", on ? "bg-primary text-white" : "bg-[#dfe7e1] text-transparent")}><Check className="size-4" strokeWidth={3} aria-hidden /></span>
        </button>
        <button type="button" aria-expanded={open} onClick={onOpen} className={cn("flex min-h-18 min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left", !on && "opacity-50")}>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] leading-snug font-semibold">{i.name}</span>
            <span className={cn("nums text-sm", i.status === "OUT_OF_STOCK" ? "font-medium text-out" : i.status === "LOW_STOCK" ? "font-medium text-low" : "text-muted-foreground")}>{i.quantity <= 0 ? t("Out of stock") : t("{a} left", { a: amount(i.quantity, i.unit) })}</span>
          </span>
          <span className="nums shrink-0 text-right whitespace-nowrap"><span className="text-[26px] leading-none font-bold text-primary">{formatNumber(buy)}</span> <span className="text-[15px] font-medium">{t(i.unit).toLowerCase()}</span></span>
          <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </div>
      {open && (
        <div className="grid gap-4 bg-background px-5 py-4 sm:pl-14">
          <div className="flex items-center gap-2">
            <button type="button" className={cn(step, "bg-card")} aria-label={t("Buy fewer {name}", { name: i.name })} onClick={() => onSet(buy - 1)}><Minus className="size-5" /></button>
            <input inputMode="numeric" aria-label={t("Amount to buy: {name}", { name: i.name })} value={buy} onChange={(e) => onSet(Number(e.target.value.replace(/\D/g, "")))} onFocus={(e) => e.target.select()} className="nums h-12 w-24 rounded-xl bg-card text-center text-xl font-bold" />
            <button type="button" className={cn(step, "bg-card")} aria-label={t("Buy more {name}", { name: i.name })} onClick={() => onSet(buy + 1)}><Plus className="size-5" /></button>
          </div>
          <div className="flex items-start gap-3.5">
            <Photo id={i.photoId} alt="" className="size-16 shrink-0" />
            <ul className="nums grid gap-1 text-[15px]">
              {reasons(i).map((r) => <li key={r}>{r}</li>)}
              <li className="text-muted-foreground">{[i.supplier, i.price !== null ? `${rupiah(i.price)} x ${formatNumber(buy)} = ${rupiah(i.price * buy)}` : t("No price")].filter(Boolean).join(", ")}</li>
              <li><Link href={i.price === null && isAdmin ? `/inventory/${i.id}/edit` : `/inventory/${i.id}`} className="font-semibold text-primary hover:underline">{i.price === null && isAdmin ? t("Add price") : t("View {code}", { code: i.sku })}</Link></li>
            </ul>
          </div>
        </div>
      )}
    </li>
  );
}
