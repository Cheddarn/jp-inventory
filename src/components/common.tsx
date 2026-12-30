"use client";
import { t } from "@/lib/i18n";
import { ChevronLeft, Inbox, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/card";
import { Input } from "./ui/form";

export function PageHeader({ title, description, action, back }: { title: string; description?: React.ReactNode; action?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-5 md:mb-6">
      {back && <Link href={back.href} className="-ml-1.5 mb-1 inline-flex h-10 items-center gap-1 rounded-lg pr-2 text-[15px] font-medium text-muted-foreground hover:text-foreground print:hidden"><ChevronLeft className="size-5" aria-hidden />{t(back.label)}</Link>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight md:text-[32px]">{title}</h1>
          {description && <div className="mt-1 max-w-[65ch] text-muted-foreground">{description}</div>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2 print:hidden [&_.bg-muted]:bg-card [&_.bg-muted]:shadow-card">{action}</div>}
      </div>
    </div>
  );
}

export function Empty({ title, children, icon: Icon = Inbox, action }: { title: string; children?: React.ReactNode; icon?: LucideIcon; action?: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-1.5 px-6 py-12 text-center">
      <Icon className="mb-1 size-9 text-[#86998c]" strokeWidth={1.5} aria-hidden />
      <p className="font-semibold">{title}</p>
      {children && <p className="max-w-[44ch] text-muted-foreground">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** Loading, failed, empty and ready, handled the same way on every list. */
export function Loaded<T>({ data, error, retry, empty, isEmpty, rows = 4, children }: {
  data: T | undefined; error?: Error; retry: () => unknown; empty?: React.ReactNode; isEmpty?: (d: T) => boolean; rows?: number; children: (d: T) => React.ReactNode;
}) {
  if (data === undefined && error) {
    return <div role="alert" className="grid justify-items-center gap-3 px-6 py-12 text-center"><p className="font-semibold">{error.message}</p><Button variant="outline" onClick={() => retry()}>{t("Try again")}</Button></div>;
  }
  if (data === undefined) return <div className="grid gap-3 p-4" aria-busy="true" aria-label={t("Loading")}>{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (empty && (isEmpty ? isEmpty(data) : Array.isArray(data) && data.length === 0)) return <>{empty}</>;
  return <>{children(data)}</>;
}

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="bg-card pl-11 shadow-card" />
    </div>
  );
}

export function Chips<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; label: string; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cn("flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors md:h-9 md:text-sm",
            value === o.value ? "bg-primary text-white" : "bg-card shadow-card hover:bg-muted")}>
          {t(o.label)}{o.count !== undefined && <span className={cn("nums", value === o.value ? "text-white/75" : "text-muted-foreground")}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export interface Column<T> { label: string; cell: (row: T) => React.ReactNode; numeric?: boolean; className?: string }

/** A table on wide screens and paper; one readable card per row on phones. */
export function DataTable<T>({ rows, columns, rowKey, title, aside, mobile }: {
  /** Column labels to repeat on phone cards. Leaves out what the card title already says. */
  mobile?: string[];
  rows: T[]; columns: Column<T>[]; rowKey: (r: T, i: number) => string; title: (r: T) => React.ReactNode; aside?: (r: T) => React.ReactNode;
}) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block print:block print:overflow-visible">
        <table className="w-full text-left text-[15px] print:text-[11px]">
          <thead className="text-sm text-muted-foreground print:text-[11px]">
            <tr>{columns.map((c) => <th key={c.label} scope="col" className={cn("px-4 pt-3 pb-2 font-medium whitespace-nowrap first:pl-5 last:pr-5 print:px-1.5 print:py-1", c.numeric && "text-right")}>{t(c.label)}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => (
              <tr key={rowKey(r, i)} className="print:break-inside-avoid">
                {columns.map((c) => <td key={c.label} className={cn("px-4 py-3 align-middle first:pl-5 last:pr-5 print:px-1.5 print:py-1", c.numeric && "nums text-right whitespace-nowrap", c.className)}>{c.cell(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y md:hidden print:hidden">
        {rows.map((r, i) => (
          <li key={rowKey(r, i)} className="p-4">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0 font-semibold">{title(r)}</div>{aside?.(r)}</div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
              {columns.filter((c) => !mobile || mobile.includes(c.label)).map((c) => {
                const cell = c.cell(r);
                if (cell === null || cell === undefined || cell === "") return null;
                return <div key={c.label} className="contents"><dt className="text-muted-foreground">{t(c.label)}</dt><dd className={cn("min-w-0 text-right break-words", c.numeric && "nums")}>{cell}</dd></div>;
              })}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

export const LoadMore = ({ more, busy, onClick }: { more: boolean; busy: boolean; onClick: () => unknown }) =>
  more ? <div className="border-t p-3 text-center print:hidden"><Button variant="ghost" busy={busy} onClick={() => onClick()}>{t("Show more")}</Button></div> : null;
