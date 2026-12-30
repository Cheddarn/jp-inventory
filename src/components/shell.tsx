"use client";
import { lang, t } from "@/lib/i18n";
import { Bell, LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, refresh, useApi } from "@/lib/client";
import { activeHref, canOpen, NAV, TABS } from "@/lib/nav";
import { startRealtime } from "@/lib/realtime";
import { syncPush, turnOffPush } from "@/lib/push-client";
import { ROLE_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LanguageSwitch } from "./language";
import { Logo } from "./logo";
import { useMeta } from "./meta";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

async function signOut() {
  await turnOffPush().catch(() => {}); // the next person on this phone shouldn't get your alerts
  await api("DELETE", "/api/session").catch(() => {});
  window.location.assign("/login");
}
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export function Shell({ children }: { children: React.ReactNode }) {
  const { me, settings, departments } = useMeta();
  const path = usePathname();
  const [more, setMore] = useState(false);
  const { data } = useApi<{ unread: number }>("/api/notifications?count=1", { refreshInterval: 60_000 });
  useEffect(() => {
    void syncPush().catch(() => {});
    if (!("serviceWorker" in navigator)) return;
    const onMessage = () => void refresh();
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);
  useEffect(() => startRealtime(), []);
  const unread = data?.unread ?? 0;
  const nav = NAV[me.role];
  const active = activeHref(me.role, path);
  const tabs = TABS[me.role].map((h) => nav.find((n) => n.href === h)!);
  const place = departments.find((d) => d.id === me.departmentId)?.name;
  const groups = [...new Set(nav.map((n) => n.group ?? ""))];
  const links = groups.map((g) => (
    <div key={g} className="grid gap-0.5">
      {g && <h2 className="mt-4 mb-1 px-3.5 text-[13px] font-medium text-muted-foreground">{t(g)}</h2>}
      {nav.filter((n) => (n.group ?? "") === g).map((n) => (
        <Link key={n.href} href={n.href} onClick={() => setMore(false)} aria-current={active === n.href ? "page" : undefined}
          className={cn("flex h-12 items-center gap-3 rounded-xl px-3.5 text-[15px] font-medium transition-colors md:h-11",
            active === n.href ? "bg-primary font-semibold text-white" : "hover:bg-[#e6ece7]")}>
          <n.icon className={cn("size-5 shrink-0", active !== n.href && "text-muted-foreground")} strokeWidth={1.8} aria-hidden />{t(n.label)}
          {n.href === "/notifications" && unread > 0 && <span className="nums ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-out px-1.5 text-xs font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
        </Link>
      ))}
    </div>
  ));
  const avatar = <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mint text-sm font-bold text-primary" aria-hidden>{initials(me.name)}</span>;
  const identity = (
    <Link href="/profile" onClick={() => setMore(false)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 hover:bg-[#e6ece7]">
      {avatar}<span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{me.name}</span><span className="block truncate text-sm text-muted-foreground">{t(place ?? ROLE_LABEL[me.role])}</span></span>
    </Link>
  );
  return (
    <div className="md:pl-68 print:pl-0">
      <aside className="fixed inset-y-0 left-0 hidden w-68 flex-col px-3 md:flex print:hidden">
        <Link href="/dashboard" className="flex items-center gap-3 px-2 pt-6 pb-6 text-lg font-bold tracking-tight"><Logo className="size-11 shrink-0" /><span className="line-clamp-2 leading-tight">{settings.clinicName}</span></Link>
        <nav aria-label={t("Main")} className="flex-1 overflow-y-auto pb-4">{links}</nav>
        <LanguageSwitch value={lang()} className="mb-3 [&>svg]:hidden" />
        <div className="flex items-center gap-1 pb-4">{identity}<button onClick={signOut} aria-label={t("Sign out")} title={t("Sign out")} className="grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-[#e6ece7]"><LogOut className="size-5" /></button></div>
      </aside>

      <header className="flex items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] md:hidden print:hidden">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 text-[17px] font-bold tracking-tight"><Logo className="size-10 shrink-0" /><span className="truncate">{settings.clinicName}</span></Link>
        <div className="flex items-center gap-2">
          <Link href="/notifications" aria-label={unread ? t("Notifications, {n} unread", { n: unread }) : t("Notifications")} className="relative grid size-11 place-items-center rounded-full bg-card shadow-card">
            <Bell className="size-5" />
            {unread > 0 && <span className="nums absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-out px-1 text-[11px] font-bold text-white ring-2 ring-background">{unread > 99 ? "99+" : unread}</span>}
          </Link>
          <Link href="/profile" aria-label={t("Profile")}>{avatar}</Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-6 pb-36 md:px-8 md:pt-9 md:pb-14 print:max-w-none print:p-0">
        {canOpen(me.role, path) ? children : (
          <div className="grid justify-items-start gap-4 py-12">
            <h1 className="text-2xl font-bold">{t("This page isn't part of your role")}</h1>
            <p className="text-muted-foreground">{t("You are signed in as {role}. Ask an Admin if you need access.", { role: t(ROLE_LABEL[me.role]) })}</p>
            <Button asChild><Link href="/dashboard">{t("Go to dashboard")}</Link></Button>
          </div>
        )}
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-linear-to-t from-background from-40% to-transparent px-4 pt-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden print:hidden">
        <nav aria-label={t("Main")} className="pointer-events-auto mx-auto grid h-[68px] max-w-md grid-cols-5 items-center rounded-full bg-card px-2 shadow-lift">
          {tabs.map((x) => {
            const on = active === x.href;
            return (
              <Link key={x.href} href={x.href} aria-current={on ? "page" : undefined} className={cn("flex h-[54px] flex-col items-center justify-center gap-1 rounded-full text-[11px] font-medium transition-colors", on ? "bg-primary text-white" : "text-muted-foreground")}>
                <x.icon className="size-[21px]" strokeWidth={on ? 2.1 : 1.8} aria-hidden />{t(x.short ?? x.label)}
              </Link>
            );
          })}
          <button onClick={() => setMore(true)} className="flex h-[54px] flex-col items-center justify-center gap-1 rounded-full text-[11px] font-medium text-muted-foreground"><Menu className="size-[21px]" strokeWidth={1.8} aria-hidden />{t("More")}</button>
        </nav>
      </div>
      <Dialog open={more} onOpenChange={setMore} title={t("Menu")}>
        <LanguageSwitch value={lang()} className="mb-4" />
        <nav aria-label={t("All pages")} className="-mx-1">{links}</nav>
        <div className="-mx-1 mt-4 flex items-center gap-2">{identity}<Button variant="outline" size="sm" onClick={signOut}><LogOut />{t("Sign out")}</Button></div>
      </Dialog>
    </div>
  );
}
