"use client";
import { t } from "@/lib/i18n";
import { ChartColumn, ChevronRight, CircleCheck, ClipboardList, PackageCheck, PackageMinus, PackageOpen, PackagePlus, Plus, TriangleAlert, Truck, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { MovementChart } from "@/components/charts";
import { Empty, Loaded } from "@/components/common";
import { StockLevels } from "@/components/levels";
import { Logo } from "@/components/logo";
import { useMeta } from "@/components/meta";
import { MovementFeed } from "@/components/movement-table";
import { Photo } from "@/components/photos";
import { PushPrompt } from "@/components/push";
import { RequestActions, RequestRow } from "@/components/request-parts";
import { StockBadge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { amount, formatNumber, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { Dashboard } from "@/server/reports";

export default function DashboardPage() {
  const { me, isStaff } = useMeta();
  const { data, error, mutate } = useApi<Dashboard>("/api/dashboard", { refreshInterval: 120_000 });
  const [greeting, setGreeting] = useState(t("Hello"));
  useEffect(() => { const h = new Date().getHours(); setGreeting(h < 11 ? t("Good morning") : h < 18 ? t("Good afternoon") : t("Good evening")); }, []);
  return (
    <>
      <h1 className="mb-5 text-[28px] leading-tight font-bold tracking-tight md:text-[32px]"><span className="block text-base font-medium tracking-normal text-muted-foreground">{greeting}</span>{me.name}</h1>
      <Loaded data={data} error={error} retry={mutate} rows={6}>
        {(d) => (
          <div className="grid gap-7">
            <div className="grid gap-5 lg:grid-cols-[3fr_2fr]"><Health d={d} /><Shortcuts d={d} /></div>
            <PushPrompt />
            {isStaff ? <StaffView d={d} /> : <ManagementView d={d} />}
          </div>
        )}
      </Loaded>
    </>
  );
}

/** The one thing to know on opening the app: is there enough on the shelves? */
function Health({ d }: { d: Dashboard }) {
  const { items, inStock, low, out } = d.counts;
  const need = low + out;
  const parts = [
    { label: t("In stock"), n: inStock, color: "bg-mint", href: "/inventory?status=IN_STOCK" },
    { label: t("Low"), n: low, color: "bg-[#f4b740]", href: "/inventory?status=LOW_STOCK" },
    { label: t("Out"), n: out, color: "bg-[#ff8d7c]", href: "/inventory?status=OUT_OF_STOCK" },
  ];
  return (
    <section className="relative flex flex-col justify-between gap-8 overflow-hidden rounded-[28px] bg-brand p-6 text-white shadow-card sm:p-7">
      <Logo bare className="pointer-events-none absolute -right-8 -bottom-10 w-56 opacity-[0.13]" />
      <div className="relative">
        <p className="text-[15px] text-white/80">{items === 1 ? t("1 item in inventory") : t("{n} items in inventory", { n: items })}</p>
        <h2 className="mt-1 max-w-[15ch] text-[30px] leading-[1.15] font-bold tracking-tight sm:text-4xl">{items === 0 ? t("Ready for your first item") : need === 0 ? t("Everything is well stocked") : need === 1 ? t("1 item needs restocking") : t("{n} items need restocking", { n: need })}</h2>
      </div>
      <div className="relative">
        <div className="flex h-3 gap-1" aria-hidden>
          {items === 0 ? <span className="flex-1 rounded-full bg-white/15" /> : parts.map((p) => p.n > 0 && <span key={p.label} className={cn("rounded-full", p.color)} style={{ flex: p.n }} />)}
        </div>
        <div className="mt-4 flex gap-8">
          {parts.map((p) => <Link key={p.label} href={p.href} className="group"><span className="nums block text-2xl font-bold">{p.n}</span><span className="flex items-center gap-1.5 text-sm text-white/80 group-hover:text-white"><span className={cn("size-2 rounded-full", p.color)} />{p.label}</span></Link>)}
        </div>
      </div>
    </section>
  );
}

function Shortcuts({ d }: { d: Dashboard }) {
  const { isStaff, isAdmin } = useMeta();
  const c = d.counts;
  const list: { href: string; label: string; icon: LucideIcon; count?: number }[] = isStaff
    ? [
        { href: "/usage", label: t("Record usage"), icon: PackageMinus }, { href: "/requests/new", label: t("Request restock"), icon: PackagePlus },
        { href: "/receiving", label: t("Confirm received"), icon: PackageOpen, count: c.sending }, { href: "/receiving", label: t("Mark stocked"), icon: PackageCheck, count: c.received },
      ]
    : [
        ...(isAdmin ? [{ href: "/inventory/new", label: t("Add item"), icon: Plus }] : [{ href: "/deliveries", label: t("Deliveries"), icon: Truck, count: c.sending }]),
        { href: "/requests", label: t("Review requests"), icon: ClipboardList, count: c.pending }, { href: "/low-stock", label: t("Low Stock"), icon: TriangleAlert },
        ...(isAdmin ? [{ href: "/users", label: t("Manage users"), icon: Users }] : [{ href: "/reports", label: t("Reports"), icon: ChartColumn }]),
      ];
  return (
    <nav aria-label={t("Shortcuts")} className="grid grid-cols-4 gap-2 lg:grid-cols-2 lg:gap-4">
      {list.map((a) => (
        <Link key={a.label} href={a.href} className="group flex flex-col items-center gap-2.5 text-center text-[13px] leading-tight font-medium lg:items-start lg:justify-between lg:rounded-3xl lg:bg-card lg:p-5 lg:text-left lg:text-base lg:font-semibold lg:shadow-card">
          <span className="relative grid size-16 place-items-center rounded-[22px] bg-card text-primary shadow-card transition-colors group-hover:bg-primary group-hover:text-white lg:size-13 lg:rounded-2xl lg:bg-primary-soft lg:shadow-none">
            <a.icon className="size-6" strokeWidth={1.9} aria-hidden />
            {Boolean(a.count) && <span className="nums absolute -top-1.5 -right-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-gold px-1.5 text-[13px] font-bold text-white ring-2 ring-background lg:ring-card">{a.count}</span>}
          </span>
          <span className="max-w-20 lg:max-w-none">{a.label}</span>
        </Link>
      ))}
    </nav>
  );
}

function Section({ title, href, link, children, className }: { title: string; href?: string; link?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0", className)}>
      <div className="mb-3 flex min-h-7 items-center justify-between gap-3"><h2 className="text-lg font-bold tracking-tight">{title}</h2>{href && <Link href={href} className="flex items-center rounded-lg text-[15px] font-semibold text-primary hover:underline">{link ?? t("See all")}<ChevronRight className="size-4" aria-hidden /></Link>}</div>
      {children}
    </section>
  );
}

function Pipeline({ d }: { d: Dashboard }) {
  const steps = [[t("Pending"), d.counts.pending, "PENDING"], [t("Approved"), d.counts.approved, "APPROVED"], [t("Sending"), d.counts.sending, "SENDING"], [t("Received"), d.counts.received, "RECEIVED"]] as const;
  return (
    <Card className="grid grid-cols-4 p-2">
      {steps.map(([label, n, s]) => (
        <Link key={s} href={`/requests?status=${s}`} className="rounded-2xl py-3 text-center transition-colors hover:bg-muted">
          <span className={cn("nums block text-[26px] leading-tight font-bold", n === 0 && "text-[#9aaa9f]")}>{n}</span><span className="text-[13px] text-muted-foreground sm:text-sm">{label}</span>
        </Link>
      ))}
    </Card>
  );
}

function ManagementView({ d }: { d: Dashboard }) {
  const { isAdmin } = useMeta();
  const toProcess = d.openRequests.filter((r) => r.status === "PENDING" || r.status === "APPROVED").slice(0, 4);
  const c = d.counts;
  return (
    <>
      <Section title={t("Restock requests")} href="/requests">
        <div className="grid gap-3">
          <Pipeline d={d} />
          {toProcess.length > 0 && <Card><ul className="divide-y">{toProcess.map((r) => <RequestRow key={r.id} request={r} action={<RequestActions request={r} size="sm" />} />)}</ul></Card>}
        </div>
      </Section>
      <Section title={t("Stock levels")} href="/low-stock" link={t("Low Stock")}><LevelsCard d={d} /></Section>
      <div className="grid gap-7 lg:grid-cols-2 lg:gap-5">
        <Section title={t("Departments")} {...(isAdmin ? { href: "/departments", link: t("Manage") } : {})}>
          <Card className="grid gap-6 p-5">
            {d.departments.map((x) => (
              <Link key={x.id} href={`/inventory?department=${x.id}`} className="group grid gap-2">
                <span className="flex justify-between gap-3"><span className="font-semibold group-hover:text-primary">{t(x.name)}</span><span className="nums text-muted-foreground">{x.items === 1 ? t("1 item") : t("{n} items", { n: x.items })}</span></span>
                <span className="flex h-2.5 gap-1" aria-hidden>
                  {x.items === 0 ? <span className="flex-1 rounded-full bg-muted" /> : ([["ok", "bg-ok-fill"], ["low", "bg-low-fill"], ["out", "bg-out-fill"]] as const).map(([k, color]) => x[k] > 0 && <span key={k} className={cn("rounded-full", color)} style={{ flex: x[k] }} />)}
                </span>
                <span className="nums text-sm text-muted-foreground">{t("{ok} in stock, {low} low, {out} out", { ok: x.ok, low: x.low, out: x.out })}</span>
              </Link>
            ))}
            {isAdmin && <p className="nums border-t pt-4 text-sm text-muted-foreground">{t("{d} departments, {u} active users, {n} units in total", { d: c.departments, u: c.users ?? 0, n: c.quantity })}</p>}
          </Card>
        </Section>
        <Section title={t("Last 14 days")}><Card className="p-5"><MovementChart data={d.chart} /></Card></Section>
        <Activity title={t("Recent activity")} rows={d.recentMovements} href="/movements" />
        <Section title={isAdmin ? t("Recently stocked") : t("Latest requests")} href="/requests?status=ALL" link={t("History")}><RequestList rows={isAdmin ? d.recentlyStocked : d.recentRequests} empty={isAdmin ? t("Completed deliveries will show here.") : t("Requests from departments will show here.")} /></Section>
      </div>
    </>
  );
}

function StaffView({ d }: { d: Dashboard }) {
  const arriving = d.openRequests.filter((r) => r.status === "SENDING" || r.status === "RECEIVED");
  return (
    <>
      {arriving.length > 0 && <Section title={t("Deliveries to confirm")}><Card><ul className="divide-y">{arriving.map((r) => <RequestRow key={r.id} request={r} action={<RequestActions request={r} size="sm" />} />)}</ul></Card></Section>}
      <Section title={t("Department requests")} href="/requests"><Pipeline d={d} /></Section>
      {d.attention.length > 0 && (
        <Section title={t("Needs restocking")} href="/low-stock">
          <Card><ul className="py-1.5">
            {d.attention.map((i) => (
              <li key={i.id} className="flex items-center gap-3.5 px-5 py-2.5">
                <Photo id={i.photoId} alt="" className="size-12 shrink-0" />
                <Link href={`/inventory/${i.id}`} className="min-w-0 flex-1"><span className="block truncate font-semibold">{i.name}</span><span className="nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground"><StockBadge status={i.status} />{t("{a} left", { a: amount(i.quantity, i.unit) })}</span></Link>
                {i.hasOpenRequest ? <span className="text-sm font-medium text-muted-foreground">{t("Requested")}</span> : <Button asChild size="sm" variant="soft"><Link href={`/requests/new?item=${i.id}`}>{t("Request")}</Link></Button>}
              </li>
            ))}
          </ul></Card>
        </Section>
      )}
      <div className="grid gap-7 lg:grid-cols-2 lg:gap-5">
        <Section title={t("Stock levels")} href="/inventory" link={t("All items")}><LevelsCard d={d} /></Section>
        <Activity title={t("Recently used")} rows={d.recentUsage} />
      </div>
    </>
  );
}

const LevelsCard = ({ d }: { d: Dashboard }) => (
  <Card>{d.levels.length ? <div className="p-5"><StockLevels rows={d.levels} /></div> : <Empty icon={CircleCheck} title={t("No stock levels yet")}>{t("Add items with a minimum to see how they compare.")}</Empty>}</Card>
);
const RequestList = ({ rows, empty }: { rows: Dashboard["openRequests"]; empty: string }) => (
  <Card>{rows.length ? <ul className="divide-y">{rows.map((r) => <RequestRow key={r.id} request={r} />)}</ul> : <Empty title={t("Nothing here yet")}>{empty}</Empty>}</Card>
);
const Activity = ({ title, rows, href }: { title: string; rows: Dashboard["recentMovements"]; href?: string }) => (
  <Section title={title} href={href}><Card>{rows.length ? <MovementFeed rows={rows} /> : <Empty title={t("No activity yet")}>{t("Stock changes will show here.")}</Empty>}</Card></Section>
);
