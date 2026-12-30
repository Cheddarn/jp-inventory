"use client";
import { t } from "@/lib/i18n";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { amount } from "@/lib/client";
import type { Item } from "@/lib/types";
import { Empty, SearchInput } from "./common";
import { Photo } from "./photos";
import { StockBadge } from "./stock";
import { Card } from "./ui/card";

/** Search, then tap. Every row is a full-width target. */
export function ItemPicker({ items, onPick, disabled }: { items: Item[]; onPick: (i: Item) => void; disabled?: (i: Item) => boolean }) {
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const rows = items.filter((i) => !q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q));
  return (
    <>
      <SearchInput className="mb-4" value={search} onChange={setSearch} placeholder={t("Search name or SKU")} />
      <Card>
        {rows.length === 0 ? <Empty title={items.length ? t("No items match") : t("No items in your department yet")}>{items.length ? t("Check the spelling or try part of the name.") : t("Ask an Admin to add them.")}</Empty> : (
          <ul className="divide-y">
            {rows.map((i) => (
              <li key={i.id}>
                <button type="button" disabled={disabled?.(i)} onClick={() => onPick(i)} className="flex min-h-[76px] w-full items-center gap-3 px-5 py-3 text-left transition-colors enabled:hover:bg-background disabled:cursor-not-allowed disabled:opacity-60 sm:px-5">
                  <Photo id={i.photoId} alt="" className="size-14 shrink-0" />
                  <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold">{i.name}</span><span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="nums text-[15px] text-muted-foreground">{t("{a} left", { a: amount(i.quantity, i.unit) })}</span>{i.status !== "IN_STOCK" && <StockBadge status={i.status} />}</span></span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
