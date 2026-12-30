"use client";
import { t } from "@/lib/i18n";
import { ArrowDownLeft, ArrowUpRight, PackageCheck, SlidersHorizontal, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { amount, formatDateTime, formatNumber, timeAgo } from "@/lib/client";
import { MOVEMENT_LABEL, type Movement, type MovementType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DataTable } from "./common";

const ICON: Record<MovementType, [LucideIcon, string]> = {
  STOCK_IN: [ArrowDownLeft, "bg-ok-soft text-ok"], RESTOCK: [PackageCheck, "bg-ok-soft text-ok"],
  STOCK_OUT: [ArrowUpRight, "bg-[#f8efdc] text-[#80601c]"], ADJUSTMENT: [SlidersHorizontal, "bg-muted text-muted-foreground"],
};
const signed = (n: number) => `${n > 0 ? "+" : "−"}${formatNumber(Math.abs(n))}`;

/** One line per change: what, who, when, and what was left. */
export function MovementFeed({ rows, hideItem, exact }: { rows: Movement[]; hideItem?: boolean; exact?: boolean }) {
  return (
    <ul className="py-1.5">
      {rows.map((m) => {
        const [Icon, tint] = ICON[m.type];
        const content = (
          <>
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-full", tint)}><Icon className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{hideItem ? t(MOVEMENT_LABEL[m.type]) : m.itemName}</span>
              <span className="block truncate text-sm text-muted-foreground">{hideItem || exact ? "" : `${t(MOVEMENT_LABEL[m.type])}, `}{m.userName.split(" ")[0]}, {exact ? formatDateTime(m.createdAt) : timeAgo(m.createdAt)}</span>
              {exact && m.notes && <span className="block text-sm">{t(m.notes)}</span>}
            </span>
            <span className="nums shrink-0 text-right"><span className={cn("block text-[17px] font-bold", m.change > 0 && "text-ok")}>{signed(m.change)}</span><span className="block text-sm text-muted-foreground">{amount(m.newQuantity, m.unit)}</span></span>
          </>
        );
        return <li key={m.id}>{hideItem ? <div className="flex items-center gap-3.5 px-5 py-2.5">{content}</div> : <Link href={`/inventory/${m.itemId}`} className="flex items-center gap-3.5 px-5 py-2.5 transition-colors hover:bg-background">{content}</Link>}</li>;
      })}
    </ul>
  );
}

export function MovementTable({ rows, hideItem }: { rows: Movement[]; hideItem?: boolean }) {
  return (
    <>
      <div className="md:hidden"><MovementFeed rows={rows} hideItem={hideItem} exact /></div>
      <div className="max-md:hidden">
        <DataTable rows={rows} rowKey={(m) => m.id} title={() => null} columns={[
          { label: "Date and time", cell: (m) => formatDateTime(m.createdAt), className: "whitespace-nowrap text-muted-foreground" },
          ...(hideItem ? [] : [{ label: "Product", cell: (m: Movement) => <Link href={`/inventory/${m.itemId}`} className="font-semibold hover:text-primary">{m.itemName}</Link> }]),
          { label: "Type", cell: (m: Movement) => t(MOVEMENT_LABEL[m.type]), className: "whitespace-nowrap" },
          { label: "Before", numeric: true, cell: (m) => formatNumber(m.previousQuantity) },
          { label: "Change", numeric: true, cell: (m) => <span className={cn("font-bold", m.change > 0 && "text-ok")}>{signed(m.change)}</span> },
          { label: "After", numeric: true, cell: (m) => amount(m.newQuantity, m.unit) },
          { label: "User", cell: (m) => <>{m.userName}<span className="block text-sm text-muted-foreground">{t(m.departmentName)}</span></> },
          { label: "Notes", cell: (m) => t(m.notes), className: "max-w-56" },
        ]} />
      </div>
    </>
  );
}
