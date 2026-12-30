"use client";
import Link from "next/link";
import { formatDateTime, formatNumber } from "@/lib/client";
import { MOVEMENT_LABEL, type Movement } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DataTable } from "./common";

const Change = ({ m }: { m: Movement }) => <span className={cn("nums font-bold", m.change > 0 && "text-ok")}>{m.change > 0 ? "+" : "−"}{formatNumber(Math.abs(m.change))}</span>;

export function MovementTable({ rows, hideItem }: { rows: Movement[]; hideItem?: boolean }) {
  const itemLink = (m: Movement) => <Link href={`/inventory/${m.itemId}`} className="font-semibold hover:text-primary">{m.itemName}</Link>;
  return (
    <DataTable rows={rows} rowKey={(m) => m.id}
      title={(m) => <>{hideItem ? MOVEMENT_LABEL[m.type] : itemLink(m)}<span className="block text-sm font-normal text-muted-foreground">{hideItem ? "" : `${MOVEMENT_LABEL[m.type]}, `}{formatDateTime(m.createdAt)}</span></>}
      aside={(m) => <span className="text-lg"><Change m={m} /></span>}
      columns={[
        { label: "Date and time", cell: (m) => formatDateTime(m.createdAt), className: "whitespace-nowrap" },
        ...(hideItem ? [] : [{ label: "Product", cell: itemLink }]),
        { label: "Type", cell: (m: Movement) => MOVEMENT_LABEL[m.type], className: "whitespace-nowrap" },
        { label: "Before", numeric: true, cell: (m) => formatNumber(m.previousQuantity) },
        { label: "Change", numeric: true, cell: (m) => <Change m={m} /> },
        { label: "After", numeric: true, cell: (m) => `${formatNumber(m.newQuantity)} ${m.unit.toLowerCase()}` },
        ...(hideItem
          ? [{ label: "User", cell: (m: Movement) => <>{m.userName}<span className="block text-sm text-muted-foreground">{m.departmentName}</span></> }]
          : [{ label: "User", cell: (m: Movement) => m.userName }, { label: "Department", cell: (m: Movement) => m.departmentName }]),
        { label: "Notes", cell: (m) => m.notes, className: "max-w-56" },
      ]} mobile={["Before", "After", "User", "Department", "Notes"]} />
  );
}
