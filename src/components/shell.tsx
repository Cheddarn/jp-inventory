"use client";
import { Bell, LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { api, useApi } from "@/lib/client";
import { activeHref, canOpen, NAV, TABS } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useMeta } from "./meta";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Logo } from "./logo";

async function signOut() {
  await api("DELETE", "/api/session").catch(() => {});
  window.location.assign("/login");
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { me, settings, departments } = useMeta();
  const path = usePathname();
  const [more, setMore] = useState(false);
  const { data } = useApi<{ unread: number }>("/api/notifications?count=1", { refreshInterval: 60_000 });
  const unread = data?.unread ?? 0;
  const nav = NAV[me.role];
  const active = activeHref(me.role, path);
  const tabs = TABS[me.role].map((h) => nav.find((n) => n.href === h)!);
  const badge = (n: number) => n > 0 && (
    <span className="nums ml-auto rounded-full bg-out px-2 py-0.5 text-xs font-bold text-white">{n > 99 ? "99+" : n}</span>
  );
  const place = departments.find((d) => d.id === me.departmentId)?.name;
  const links = nav.map((n) => (
    <Link key={n.href} href={n.href} onClick={() => setMore(false)} aria-current={active === n.href ? "page" : undefined}
      className={cn("flex h-12 items-center gap-3 rounded-lg px-3 text-[15px] font-medium transition-colors md:h-10",
        active === n.href ? "bg-primary-soft font-semibold text-primary" : "hover:bg-muted")}>
      <n.icon className="size-5 shrink-0" aria-hidden />{n.label}{n.href === "/notifications" && badge(unread)}
    </Link>
  ));
  const identity = (
    <Link href="/profile" onClick={() => setMore(false)} className="block min-w-0 flex-1 rounded-lg px-3 py-2 hover:bg-muted">
      <span className="block truncate text-[15px] font-semibold">{me.name}</span>
      <span className="block truncate text-sm text-muted-foreground">{ROLE_LABEL[me.role]}{place && place !== ROLE_LABEL[me.role] ? `, ${place}` : ""}</span>
    </Link>
  );
  return (
    <div className="md:pl-64 print:pl-0">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r bg-card md:flex print:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5 px-5 pt-6 pb-5 font-bold"><Logo className="size-8 shrink-0" /><span className="line-clamp-2 leading-tight">{settings.clinicName}</span></Link>
        <nav aria-label="Main" className="grid flex-1 content-start gap-0.5 overflow-y-auto px-3">{links}</nav>
        <div className="flex items-center gap-1 border-t p-2">{identity}
          <button onClick={signOut} aria-label="Sign out" title="Sign out" className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><LogOut className="size-5" /></button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card px-4 md:hidden print:hidden">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 font-bold"><Logo className="size-7 shrink-0" /><span className="truncate">{settings.clinicName}</span></Link>
        <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative -mr-2 grid size-11 place-items-center rounded-lg">
          <Bell className="size-6" />
          {unread > 0 && <span className="nums absolute top-0.5 right-0 grid h-5 min-w-5 place-items-center rounded-full border-2 border-card bg-out px-1 text-[11px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12 print:max-w-none print:p-0">
        {canOpen(me.role, path) ? children : (
          <div className="grid justify-items-start gap-4 py-12">
            <h1 className="text-2xl font-bold">This page isn&apos;t part of your role</h1>
            <p className="text-muted-foreground">You are signed in as {ROLE_LABEL[me.role]}. Ask an Admin if you need access.</p>
            <Button asChild><Link href="/dashboard">Go to dashboard</Link></Button>
          </div>
        )}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} aria-current={active === t.href ? "page" : undefined}
            className={cn("flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium", active === t.href ? "font-semibold text-primary" : "text-muted-foreground")}>
            <span className={cn("grid h-7 w-12 place-items-center rounded-full", active === t.href && "bg-primary-soft")}><t.icon className="size-[22px]" aria-hidden /></span>{t.short ?? t.label}
          </Link>
        ))}
        <button onClick={() => setMore(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground">
          <span className="grid h-7 place-items-center"><Menu className="size-[22px]" aria-hidden /></span>More
        </button>
      </nav>
      <Dialog open={more} onOpenChange={setMore} title="Menu">
        <nav aria-label="All pages" className="-mx-2 grid gap-0.5">{links}</nav>
        <div className="-mx-2 mt-3 flex items-center gap-2 border-t pt-3">{identity}<Button variant="outline" size="sm" onClick={signOut}><LogOut />Sign out</Button></div>
      </Dialog>
    </div>
  );
}
