import { Check, CircleDashed, CircleX, PackageCheck, PackageOpen, ThumbsUp, TriangleAlert, Truck, type LucideIcon } from "lucide-react";
import { amount, formatNumber } from "@/lib/client";
import { REQUEST_LABEL, STOCK_LABEL, type Item, type RequestStatus, type StockStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STOCK: Record<StockStatus, { pill: string; fill: string; icon: LucideIcon }> = {
  IN_STOCK: { pill: "bg-ok-soft text-ok", fill: "bg-ok-fill", icon: Check },
  LOW_STOCK: { pill: "bg-low-soft text-low", fill: "bg-low-fill", icon: TriangleAlert },
  OUT_OF_STOCK: { pill: "bg-out-soft text-out", fill: "bg-out-fill", icon: CircleX },
};
const pill = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] leading-none font-semibold whitespace-nowrap [&_svg]:size-3.5";

export function StockBadge({ status }: { status: StockStatus }) {
  const s = STOCK[status];
  return <span className={cn(pill, s.pill)}><s.icon aria-hidden />{STOCK_LABEL[status]}</span>;
}

/** How full the shelf is. The upright line marks the minimum, so "low" is visible before you read a number. */
export function StockGauge({ item, showLabels }: { item: Pick<Item, "quantity" | "minStock" | "unit" | "status">; showLabels?: boolean }) {
  const max = Math.max(item.quantity, item.minStock * 2, 1);
  const at = (n: number) => `${Math.min(100, (n / max) * 100)}%`;
  return (
    <div role="img" aria-label={`${amount(item.quantity, item.unit)} in stock, minimum ${formatNumber(item.minStock)}`}>
      <div className="relative h-2.5 rounded-full bg-[#e3e9f0] print:border">
        <div className={cn("h-full rounded-full transition-[width] duration-500", STOCK[item.status].fill)} style={{ width: at(item.quantity) }} />
        {item.minStock > 0 && <div className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card" style={{ left: at(item.minStock) }} />}
      </div>
      {showLabels && item.minStock > 0 && (
        <div className="relative mt-1.5 h-5 text-sm text-muted-foreground" aria-hidden>
          <span className="nums absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(2.75rem, ${at(item.minStock)}, calc(100% - 2.75rem))` }}>Minimum {formatNumber(item.minStock)}</span>
        </div>
      )}
    </div>
  );
}

const REQUEST: Record<RequestStatus, { pill: string; icon: LucideIcon }> = {
  PENDING: { pill: "bg-low-soft text-low", icon: CircleDashed },
  APPROVED: { pill: "bg-primary-soft text-primary", icon: ThumbsUp },
  REJECTED: { pill: "bg-out-soft text-out", icon: CircleX },
  SENDING: { pill: "bg-[#ece8fb] text-[#5434b8]", icon: Truck },
  RECEIVED: { pill: "bg-[#ddf3f1] text-[#0b655a]", icon: PackageOpen },
  STOCKED: { pill: "bg-ok-soft text-ok", icon: PackageCheck },
};
export function RequestBadge({ status }: { status: RequestStatus }) {
  const s = REQUEST[status];
  return <span className={cn(pill, s.pill)}><s.icon aria-hidden />{REQUEST_LABEL[status]}</span>;
}

const STEPS: RequestStatus[] = ["PENDING", "APPROVED", "SENDING", "RECEIVED", "STOCKED"];
/** Where a request is on its way from "asked for" to "on the shelf". */
export function RequestTrack({ status }: { status: RequestStatus }) {
  const steps: RequestStatus[] = status === "REJECTED" ? ["PENDING", "REJECTED"] : STEPS;
  const current = steps.indexOf(status);
  return (
    <ol className="flex" aria-label={`Status: ${REQUEST_LABEL[status]}`}>
      {steps.map((s, i) => {
        const Icon = REQUEST[s].icon;
        const done = i <= current;
        return (
          <li key={s} aria-current={i === current ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
            {i > 0 && <span className={cn("absolute top-[17px] right-1/2 h-0.5 w-full", done ? "bg-primary" : "bg-border")} />}
            <span className={cn("relative z-10 grid size-9 place-items-center rounded-full border-2 bg-card",
              s === "REJECTED" ? "border-out bg-out text-white" : i === current ? "border-primary bg-primary text-white" : done ? "border-primary text-primary" : "text-muted-foreground/60")}>
              <Icon className="size-[18px]" aria-hidden />
            </span>
            <span className={cn("text-[13px]", i === current ? "font-bold" : done ? "font-medium" : "text-muted-foreground")}>{REQUEST_LABEL[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}
