"use client";
import { Boxes, Plus, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Empty, Loaded, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Photo } from "@/components/photos";
import { StockBadge, StockGauge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { formatNumber, useApi } from "@/lib/client";
import { STOCK_LABEL, type Item } from "@/lib/types";
import { cn } from "@/lib/utils";

const SORTS: Record<string, { label: string; by: (a: Item, b: Item) => number }> = {
  name: { label: "Name, A to Z", by: (a, b) => a.name.localeCompare(b.name) },
  low: { label: "Quantity, lowest first", by: (a, b) => a.quantity - b.quantity },
  high: { label: "Quantity, highest first", by: (a, b) => b.quantity - a.quantity },
  updated: { label: "Recently updated", by: (a, b) => b.updatedAt.localeCompare(a.updatedAt) },
  created: { label: "Newest", by: (a, b) => b.createdAt.localeCompare(a.createdAt) },
};
const PAGE = 24;

export default function InventoryPage() {
  const { isAdmin, isStaff, departments, categories, departmentNames, categoryName } = useMeta();
  const params = useSearchParams();
  const { data, error, mutate } = useApi<Item[]>("/api/items");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState(params.get("department") ?? "");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [sort, setSort] = useState("name");
  const [showFilters, setShowFilters] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const active = [department, category, status].filter(Boolean).length;
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((i) =>
      (!q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)) && (!department || i.departmentIds.includes(department)) &&
      (!category || i.categoryId === category) && (!status || i.status === status)).sort(SORTS[sort].by);
  }, [data, search, department, category, status, sort]);
  const pick = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { set(e.target.value); setShown(PAGE); };
  const add = isAdmin && <Button asChild><Link href="/inventory/new"><Plus />Add item</Link></Button>;

  return (
    <>
      <PageHeader title={isStaff ? "My inventory" : "Inventory"} description={data && `${rows.length} ${rows.length === 1 ? "item" : "items"}`} action={add} />
      <div className="mb-4 grid gap-3">
        <div className="flex gap-2">
          <SearchInput className="flex-1" value={search} onChange={(v) => { setSearch(v); setShown(PAGE); }} placeholder="Search name or SKU" />
          <Button variant="outline" className="px-4 md:hidden" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal />Filter{active > 0 && ` (${active})`}</Button>
        </div>
        <div className={cn("grid-cols-2 gap-2 md:grid md:grid-cols-4", showFilters ? "grid" : "hidden")}>
          {!isStaff && <Select aria-label="Department" value={department} onChange={pick(setDepartment)}><option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>}
          <Select aria-label="Category" value={category} onChange={pick(setCategory)}><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select aria-label="Stock status" value={status} onChange={pick(setStatus)}><option value="">Any status</option>{Object.entries(STOCK_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <Select aria-label="Sort by" value={sort} onChange={pick(setSort)}>{Object.entries(SORTS).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}</Select>
        </div>
      </div>
      <Loaded data={data} error={error} retry={mutate} isEmpty={() => rows.length === 0} empty={
        <Card>{data?.length ? <Empty title="No items match" action={<Button variant="outline" onClick={() => { setSearch(""); setDepartment(""); setCategory(""); setStatus(""); }}>Clear filters</Button>}>Try a different name, or clear the filters.</Empty>
          : <Empty icon={Boxes} title="No inventory items yet" action={add}>{isAdmin ? "Add your first item with its current quantity and minimum level." : "An Admin adds items to your department."}</Empty>}</Card>
      }>
        {() => (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rows.slice(0, shown).map((i) => (
                <li key={i.id}>
                  <Link href={`/inventory/${i.id}`} className="flex h-full gap-3.5 rounded-2xl border bg-card p-3.5 shadow-card transition-colors hover:border-primary">
                    <Photo id={i.photoId} alt={i.name} className="size-[72px] shrink-0" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="line-clamp-2 leading-snug font-semibold">{i.name}</span>
                      <span className="truncate text-sm text-muted-foreground">{i.sku}, {isStaff ? categoryName(i.categoryId) : departmentNames(i.departmentIds)}</span>
                      <div className="mt-auto pt-2.5">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                          <span className="nums"><span className="text-xl font-bold">{formatNumber(i.quantity)}</span> <span className="text-[15px] text-muted-foreground">{i.unit.toLowerCase()}</span></span>
                          <StockBadge status={i.status} />
                        </div>
                        <StockGauge item={i} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {rows.length > shown && <div className="mt-5 text-center"><Button variant="outline" onClick={() => setShown(shown + PAGE)}>Show more ({rows.length - shown} left)</Button></div>}
          </>
        )}
      </Loaded>
    </>
  );
}
