"use client";
import { t } from "@/lib/i18n";
import { Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Empty, Loaded, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Photo } from "@/components/photos";
import { StockBadge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toNumber } from "@/components/ui/form";
import { amount, api, attempt, useApi } from "@/lib/client";
import { round2, stockStatus, type Item } from "@/lib/types";

export default function MinimumsPage() {
  const { data, error, mutate } = useApi<Item[]>("/api/items");
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  return (
    <>
      <PageHeader title={t("Minimum stock")} description={t("Each item has its own minimum. At or below it, the item counts as low and alerts go out.")} />
      <SearchInput className="mb-4" value={search} onChange={setSearch} placeholder={t("Search name or SKU")} />
      <Card>
        <Loaded data={data?.filter((i) => !q || `${i.name} ${i.sku}`.toLowerCase().includes(q))} error={error} retry={mutate} empty={<Empty title={q ? t("No items match") : t("No inventory items yet")}>{q ? t("Try part of the name.") : t("Add items first, then set their minimums here.")}</Empty>}>
          {(rows) => <ul className="divide-y">{rows.map((i) => <Row key={`${i.id}${i.minStock}`} item={i} />)}</ul>}
        </Loaded>
      </Card>
    </>
  );
}

function Row({ item }: { item: Item }) {
  const { departmentNames } = useMeta();
  const [value, setValue] = useState(String(item.minStock));
  const [busy, setBusy] = useState(false);
  const n = toNumber(value);
  const valid = !Number.isNaN(n) && n >= 0;
  const changed = valid && n !== item.minStock;
  const step = (d: number) => setValue(String(Math.max(0, round2((valid ? n : 0) + d))));
  const side = "grid size-11 shrink-0 place-items-center rounded-xl bg-muted hover:bg-[#e3eae4]";
  return (
    <li>
      <form className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4" onSubmit={async (e) => {
        e.preventDefault();
        if (!changed) return;
        setBusy(true);
        await attempt(() => api("PUT", `/api/items/${item.id}/minimum`, { minStock: n }), t("{name}: minimum is now {a}", { name: item.name, a: amount(n, item.unit) }));
        setBusy(false);
      }}>
        <Link href={`/inventory/${item.id}`} className="flex min-w-0 flex-1 basis-60 items-center gap-3.5">
          <Photo id={item.photoId} alt="" className="size-12 shrink-0" />
          <span className="min-w-0"><span className="block truncate font-semibold">{item.name}</span><span className="nums block truncate text-sm text-muted-foreground">{t("{a} in stock", { a: amount(item.quantity, item.unit) })}, {departmentNames(item.departmentIds)}</span></span>
        </Link>
        <span className="hidden w-32 md:block"><StockBadge status={stockStatus(item.quantity, valid ? n : item.minStock)} /></span>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button type="button" className={side} aria-label={t("Lower minimum for {name}", { name: item.name })} onClick={() => step(-1)}><Minus className="size-4" /></button>
          <input value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" aria-label={t("Minimum for {name}", { name: item.name })} className="nums h-11 w-20 rounded-xl bg-muted text-center text-lg font-bold" />
          <button type="button" className={side} aria-label={t("Raise minimum for {name}", { name: item.name })} onClick={() => step(1)}><Plus className="size-4" /></button>
          <span className="flex-1 text-sm text-muted-foreground sm:w-16 sm:flex-none">{t(item.unit).toLowerCase()}</span>
          <Button type="submit" size="sm" busy={busy} disabled={!changed} variant={changed ? "default" : "outline"}>{t("Save")}</Button>
        </div>
      </form>
    </li>
  );
}
