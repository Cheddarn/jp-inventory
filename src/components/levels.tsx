"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { formatNumber } from "@/lib/client";
import { STOCK_LABEL, type StockStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface Level { id?: string; name: string; quantity: number; minStock: number; unit: string; status: StockStatus }
export const LEVEL_CAP = 2.5;
export const FILL: Record<StockStatus, string> = { IN_STOCK: "bg-ok-fill", LOW_STOCK: "bg-low-fill", OUT_OF_STOCK: "bg-out-fill" };

export const Legend = ({ className }: { className?: string }) => (
  <div className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground", className)}>
    {(Object.keys(FILL) as StockStatus[]).map((s) => <span key={s} className="flex items-center gap-2"><span className={cn("size-3 rounded-[3px]", FILL[s])} />{t(STOCK_LABEL[s])}</span>)}
    <span className="flex items-center gap-2"><span className="h-3.5 w-[3px] rounded-full bg-foreground" />{t("Minimum")}</span>
  </div>
);

/** Every bar is measured against that item's own minimum, so one line works for boxes, bottles and liters alike. */
export function StockLevels({ rows }: { rows: Level[] }) {
  return (
    <figure>
      <Legend className="mb-4" />
      <div className="relative">
        <ul className="grid gap-3.5">
          {rows.map((r) => {
            const width = Math.min(r.quantity / r.minStock, LEVEL_CAP) / LEVEL_CAP;
            const label = <span className="line-clamp-1 text-[15px] font-medium">{r.name}</span>;
            return (
              <li key={r.id ?? r.name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[11rem_1fr_9.5rem]">
                {r.id ? <Link href={`/inventory/${r.id}`} className="min-w-0 hover:text-primary">{label}</Link> : label}
                <div className="relative order-3 col-span-2 h-3 rounded-full bg-[#e1e9e3] sm:order-none sm:col-span-1">
                  <div className={cn("h-full rounded-full", FILL[r.status])} style={{ width: `${width * 100}%` }} />
                  <span className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card" style={{ left: `${100 / LEVEL_CAP}%` }} />
                </div>
                <span className="nums text-right text-sm text-muted-foreground"><strong className="text-[15px] text-foreground">{formatNumber(r.quantity)}</strong> {t("of min. {a}", { a: `${formatNumber(r.minStock)} ${t(r.unit).toLowerCase()}` })}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <figcaption className="mt-4 text-sm text-muted-foreground">{t("Lowest first, compared with each item's minimum. A full bar means {n} times the minimum or more.", { n: LEVEL_CAP })}</figcaption>
    </figure>
  );
}
