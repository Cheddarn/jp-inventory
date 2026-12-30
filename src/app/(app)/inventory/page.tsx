"use client";
import { t } from "@/lib/i18n";
import { Boxes, Plus, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Chips, Empty, Loaded, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { PdfButton } from "@/components/pdf-button";
import { Photo } from "@/components/photos";
import { StockBadge, StockGauge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { formatNumber, today, useApi } from "@/lib/client";
import { STOCK_LABEL, type Item, type StockStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const SORTS: Record<string, { label: string; by: (a: Item, b: Item) => number }> = {
  name: { label: t("Name, A to Z"), by: (a, b) => a.name.localeCompare(b.name) },
  low: { label: t("Quantity, lowest first"), by: (a, b) => a.quantity - b.quantity },
  high: { label: t("Quantity, highest first"), by: (a, b) => b.quantity - a.quantity },
  updated: { label: t("Recently updated"), by: (a, b) => b.updatedAt.localeCompare(a.updatedAt) },
  created: { label: t("Newest"), by: (a, b) => b.createdAt.localeCompare(a.createdAt) },
};
const PAGE = 24;

export default function InventoryPage() {
  const { me, settings, isAdmin, isStaff, departments, categories, departmentNames, categoryName } = useMeta();
  const params = useSearchParams();
  const { data, error, mutate } = useApi<Item[]>("/api/items");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState(params.get("department") ?? "");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [sort, setSort] = useState("name");
  const [showFilters, setShowFilters] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const active = [department, category].filter(Boolean).length;
  const matching = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((i) =>
      (!q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)) && (!department || i.departmentIds.includes(department)) &&
      (!category || i.categoryId === category));
  }, [data, search, department, category]);
  const rows = useMemo(() => matching.filter((i) => !status || i.status === status).sort(SORTS[sort].by), [matching, status, sort]);
  const count = (s: string) => matching.filter((i) => i.status === s).length;
  const pick = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { set(e.target.value); setShown(PAGE); };
  const scope = [t(departments.find((d) => d.id === department)?.name ?? (isStaff ? departments[0]?.name : "All departments") ?? ""), t(categories.find((c) => c.id === category)?.name ?? ""), status && t(STOCK_LABEL[status as StockStatus]), search.trim() && t("matching \"{q}\"", { q: search.trim() })].filter(Boolean).join(", ");
  const pdf = (
    <PdfButton disabled={!rows.length} make={(p) => p.stockPdf({ clinicName: settings.clinicName, title: t("Stock report"), scope, by: me.name, file: `${t("stock-report")}-${today()}` },
      rows.map((i) => ({ name: i.name, sku: i.sku, category: categoryName(i.categoryId), department: departmentNames(i.departmentIds), quantity: i.quantity, minStock: i.minStock, unit: i.unit, location: i.location })))} />
  );
  const add = isAdmin && <Button asChild><Link href="/inventory/new"><Plus />{t("Add item")}</Link></Button>;

  return (
    <>
      <PageHeader title={isStaff ? t("Department stock") : t("Inventory")} action={<>{pdf}{add}</>} />
      <div className="mb-4 grid gap-3">
        <div className="flex gap-2">
          <SearchInput className="flex-1" value={search} onChange={(v) => { setSearch(v); setShown(PAGE); }} placeholder={t("Search name or SKU")} />
          <Button variant="outline" className="bg-card px-4 shadow-card md:hidden" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal />{t("Filter")}{active > 0 && ` (${active})`}</Button>
        </div>
        <div className={cn("grid-cols-2 gap-2 md:grid md:grid-cols-3 [&>select]:bg-card [&>select]:shadow-card", showFilters ? "grid" : "hidden")}>
          {!isStaff && <Select aria-label={t("Department")} value={department} onChange={pick(setDepartment)}><option value="">{t("All departments")}</option>{departments.map((d) => <option key={d.id} value={d.id}>{t(d.name)}</option>)}</Select>}
          <Select aria-label={t("Category")} value={category} onChange={pick(setCategory)}><option value="">{t("All categories")}</option>{categories.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}</Select>
          <Select aria-label={t("Sort by")} value={sort} onChange={pick(setSort)}>{Object.entries(SORTS).map(([v, s]) => <option key={v} value={v}>{t(s.label)}</option>)}</Select>
        </div>
        <Chips label={t("Stock status")} value={status} onChange={(v) => { setStatus(v); setShown(PAGE); }} options={[{ value: "", label: "All", count: matching.length }, ...(Object.keys(STOCK_LABEL) as StockStatus[]).map((v) => ({ value: v as string, label: t(STOCK_LABEL[v]), count: count(v) }))]} />
      </div>
      <Loaded data={data} error={error} retry={mutate} isEmpty={() => rows.length === 0} empty={
        <Card>{data?.length ? <Empty title={t("No items match")} action={<Button variant="outline" onClick={() => { setSearch(""); setDepartment(""); setCategory(""); setStatus(""); }}>{t("Clear filters")}</Button>}>{t("Try a different name, or clear the filters.")}</Empty>
          : <Empty icon={Boxes} title={t("No inventory items yet")} action={add}>{isAdmin ? t("Add your first item with its current quantity and minimum level.") : t("An Admin adds items to your department.")}</Empty>}</Card>
      }>
        {() => (
          <>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {rows.slice(0, shown).map((i) => (
                <li key={i.id} className="min-w-0">
                  <Link href={`/inventory/${i.id}`} className="flex h-full flex-col gap-3.5 rounded-3xl bg-card p-4 shadow-card transition-shadow hover:shadow-lift">
                    <div className="flex items-start gap-3.5">
                      <Photo id={i.photoId} alt="" className="size-14 shrink-0" />
                      <div className="min-w-0 flex-1"><span className="line-clamp-2 leading-snug font-semibold">{i.name}</span><span className="mt-0.5 block truncate text-sm text-muted-foreground">{isStaff ? categoryName(i.categoryId) : departmentNames(i.departmentIds)}</span></div>
                      <div className="nums shrink-0 text-right"><span className="block text-2xl leading-tight font-bold">{formatNumber(i.quantity)}</span><span className="text-sm text-muted-foreground">{t(i.unit).toLowerCase()}</span></div>
                    </div>
                    <div className="mt-auto grid gap-2.5"><StockGauge item={i} /><div className="flex items-center justify-between"><StockBadge status={i.status} /><span className="nums text-sm text-muted-foreground">{t("Min. {n}", { n: i.minStock })}</span></div></div>
                  </Link>
                </li>
              ))}
            </ul>
            {rows.length > shown && <div className="mt-5 text-center"><Button variant="outline" onClick={() => setShown(shown + PAGE)}>{t("Show more ({n} left)", { n: rows.length - shown })}</Button></div>}
          </>
        )}
      </Loaded>
    </>
  );
}
