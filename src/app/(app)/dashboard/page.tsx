"use client";
import { ClipboardCheck, PackageCheck, PackageMinus, PackageOpen, PackagePlus, ChevronRight, CircleCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { MovementChart } from "@/components/charts";
import { Empty, Loaded, PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Photo } from "@/components/photos";
import { RequestActions, RequestRow } from "@/components/request-parts";
import { StockBadge, StockGauge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { amount, formatNumber, timeAgo, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { Movement } from "@/lib/types";
import type { Dashboard } from "@/server/reports";

export default function DashboardPage() {
  const { me, isStaff, departments } = useMeta();
  const { data, error, mutate } = useApi<Dashboard>("/api/dashboard", { refreshInterval: 120_000 });
  const place = isStaff ? departments[0]?.name : null;
  return (
    <>
      <PageHeader title={`Hello, ${me.name.split(" ")[0]}`} description={place ? `${place} supplies` : "Stock and restock requests across the clinic"} />
      <Loaded data={data} error={error} retry={mutate} rows={6}>{(d) => (isStaff ? <StaffView d={d} /> : <ManagementView d={d} />)}</Loaded>
    </>
  );
}

function Figures({ items }: { items: { label: string; value: number; href: string; tone?: "low" | "out" }[] }) {
  return (
    <Card className="overflow-hidden">
      <div className={cn("-mr-px -mb-px grid grid-cols-2", items.length % 5 === 0 ? "sm:grid-cols-5" : "sm:grid-cols-4")}>
        {items.map((f) => (
          <Link key={f.label} href={f.href} className="border-r border-b px-4 py-3.5 transition-colors hover:bg-background sm:px-5">
            <span className={cn("nums block text-[28px] leading-tight font-bold", f.value > 0 && f.tone === "low" && "text-low", f.value > 0 && f.tone === "out" && "text-out")}>{formatNumber(f.value)}</span>
            <span className="text-[15px] text-muted-foreground">{f.label}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

const More = ({ href, children }: { href: string; children: string }) => <Link href={href} className="-mr-2 flex h-11 items-center rounded-lg px-2 text-[15px] font-semibold text-primary hover:underline">{children}</Link>;

function ManagementView({ d }: { d: Dashboard }) {
  const { isAdmin } = useMeta();
  const c = d.counts;
  const toProcess = d.openRequests.filter((r) => r.status === "PENDING" || r.status === "APPROVED").slice(0, 5);
  return (
    <div className="grid gap-5">
      <Card>
        <CardHeader title={toProcess.length ? "Requests to process" : "No requests waiting"} action={<More href="/requests">All requests</More>} />
        {toProcess.length
          ? <ul className="divide-y">{toProcess.map((r) => <RequestRow key={r.id} request={r} action={<RequestActions request={r} size="sm" />} />)}</ul>
          : <p className="flex items-center gap-2 px-4 pb-5 text-muted-foreground sm:px-5"><CircleCheck className="size-5 text-ok" aria-hidden />Every request has been handled.</p>}
      </Card>
      <Figures items={[
        { label: "Inventory items", value: c.items, href: "/inventory" },
        { label: "Low stock", value: c.low, href: "/low-stock", tone: "low" },
        { label: "Out of stock", value: c.out, href: "/low-stock", tone: "out" },
        { label: "Pending requests", value: c.pending, href: "/requests?status=PENDING" },
        { label: "Approved", value: c.approved, href: "/requests?status=APPROVED" },
        { label: "Sending", value: c.sending, href: "/requests?status=SENDING" },
        ...(isAdmin
          ? [{ label: "Departments", value: c.departments, href: "/departments" }, { label: "Active users", value: c.users ?? 0, href: "/users" }, { label: "Total stock, all units", value: c.quantity, href: "/inventory" }, { label: "In stock", value: c.inStock, href: "/inventory?status=IN_STOCK" }]
          : [{ label: "Received", value: c.received, href: "/requests?status=RECEIVED" }, { label: "Total stock, all units", value: c.quantity, href: "/inventory" }]),
      ]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Attention d={d} />
        <Card>
          <CardHeader title="Stock by department" />
          <div className="grid gap-5 px-4 pt-1 pb-5 sm:px-5">
            {d.departments.map((x) => (
              <Link key={x.id} href={`/inventory?department=${x.id}`} className="group grid gap-2">
                <span className="flex justify-between gap-3"><span className="font-semibold group-hover:text-primary">{x.name}</span><span className="nums text-muted-foreground">{x.items} {x.items === 1 ? "item" : "items"}</span></span>
                <span className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-[#e3e9f0]" aria-hidden>
                  {([["ok", "bg-ok-fill"], ["low", "bg-low-fill"], ["out", "bg-out-fill"]] as const).map(([k, color]) => x[k] > 0 && <span key={k} className={color} style={{ flex: x[k] }} />)}
                </span>
                <span className="nums text-sm text-muted-foreground">{x.ok} in stock, {x.low} low, {x.out} out</span>
              </Link>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Stock transactions, last 14 days" />
          <div className="px-4 pt-1 pb-4 sm:px-5"><MovementChart data={d.chart} /></div>
        </Card>
        <RecentMovements title="Recent inventory activity" rows={d.recentMovements} />
        <RequestList title={isAdmin ? "Recently stocked" : "Recent restock activity"} rows={isAdmin ? d.recentlyStocked : d.recentRequests} empty={isAdmin ? "Completed deliveries will show here." : "Requests from departments will show here."} />
      </div>
    </div>
  );
}

function StaffView({ d }: { d: Dashboard }) {
  const c = d.counts;
  const actions: { href: string; label: string; icon: LucideIcon; count?: number }[] = [
    { href: "/usage", label: "Record usage", icon: PackageMinus },
    { href: "/requests/new", label: "Request restock", icon: PackagePlus },
    { href: "/receiving", label: "Confirm received", icon: PackageOpen, count: c.sending },
    { href: "/receiving", label: "Mark stocked", icon: PackageCheck, count: c.received },
    { href: "/inventory", label: "View stock", icon: ClipboardCheck },
  ];
  const mine = d.openRequests.filter((r) => r.status === "PENDING" || r.status === "APPROVED").slice(0, 5);
  const arriving = d.openRequests.filter((r) => r.status === "SENDING" || r.status === "RECEIVED");
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {actions.map((a, i) => (
          <Link key={a.label} href={a.href} className={cn("relative flex min-h-24 flex-col justify-between gap-3 rounded-2xl p-4 font-semibold shadow-card transition-colors",
            i === 0 ? "bg-primary text-white hover:bg-primary-hover" : "border bg-card hover:border-primary hover:bg-primary-soft", i === 4 && "col-span-2 min-h-0 flex-row items-center justify-start sm:col-span-1 sm:min-h-24 sm:flex-col sm:items-start sm:justify-between")}>
            <a.icon className={cn("size-7", i !== 0 && "text-primary")} strokeWidth={1.8} aria-hidden />{a.label}
            {Boolean(a.count) && <span className="nums absolute top-3 right-3 grid h-7 min-w-7 place-items-center rounded-full bg-low-fill px-2 text-sm font-bold text-foreground">{a.count}</span>}
          </Link>
        ))}
      </div>
      {arriving.length > 0 && (
        <Card><CardHeader title="Deliveries for you" /><ul className="divide-y">{arriving.map((r) => <RequestRow key={r.id} request={r} action={<RequestActions request={r} size="sm" />} />)}</ul></Card>
      )}
      <Figures items={[
        { label: "Items", value: c.items, href: "/inventory" }, { label: "In stock", value: c.inStock, href: "/inventory?status=IN_STOCK" },
        { label: "Low stock", value: c.low, href: "/low-stock", tone: "low" }, { label: "Out of stock", value: c.out, href: "/low-stock", tone: "out" },
        { label: "Pending requests", value: c.pending, href: "/requests?status=PENDING" }, { label: "Approved", value: c.approved, href: "/requests?status=APPROVED" },
        { label: "Being sent", value: c.sending, href: "/receiving" }, { label: "Received", value: c.received, href: "/receiving" },
      ]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Attention d={d} />
        <RequestList title="Requests in progress" rows={mine} empty="Requests you send will show here until they are on their way." />
        <RecentMovements title="Recently used" rows={d.recentUsage} />
      </div>
    </div>
  );
}

function Attention({ d }: { d: Dashboard }) {
  const { isManagement } = useMeta();
  return (
    <Card>
      <CardHeader title="Needs restocking" action={d.attention.length > 0 && <More href="/low-stock">See all</More>} />
      {d.attention.length === 0 ? <Empty icon={CircleCheck} title={d.counts.items ? "Everything is above its minimum" : "No inventory items yet"} /> : (
        <ul className="divide-y">
          {d.attention.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <Photo id={i.photoId} alt={i.name} className="size-12 shrink-0" />
              <Link href={`/inventory/${i.id}`} className="grid min-w-0 flex-1 gap-1.5"><span className="truncate font-semibold hover:text-primary">{i.name}</span><StockGauge item={i} /><span className="nums text-sm text-muted-foreground">{amount(i.quantity, i.unit)} left, min. {formatNumber(i.minStock)}</span></Link>
              {isManagement ? <StockBadge status={i.status} /> : i.hasOpenRequest ? <span className="text-sm font-medium text-muted-foreground">Requested</span>
                : <Button asChild size="sm" variant="soft"><Link href={`/requests/new?item=${i.id}`}>Request</Link></Button>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
const RequestList = ({ title, rows, empty }: { title: string; rows: Dashboard["openRequests"]; empty: string }) => (
  <Card><CardHeader title={title} />{rows.length ? <ul className="divide-y">{rows.map((r) => <RequestRow key={r.id} request={r} />)}</ul> : <Empty title="Nothing here yet">{empty}</Empty>}</Card>
);
const RecentMovements = ({ title, rows }: { title: string; rows: Movement[] }) => (
  <Card>
    <CardHeader title={title} />
    {rows.length === 0 ? <Empty title="No activity yet">Stock changes will show here.</Empty> : (
      <ul className="divide-y">
        {rows.map((m) => (
          <li key={m.id}><Link href={`/inventory/${m.itemId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-background sm:px-5">
            <span className={cn("nums w-16 shrink-0 text-lg font-bold", m.change > 0 ? "text-ok" : "text-foreground")}>{m.change > 0 ? "+" : "−"}{formatNumber(Math.abs(m.change))}</span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.itemName}</span><span className="block truncate text-sm text-muted-foreground">{m.userName}, {timeAgo(m.createdAt)}</span></span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link></li>
        ))}
      </ul>
    )}
  </Card>
);
