"use client";
import { t } from "@/lib/i18n";
import { Bell, CheckCheck, CircleX, PackageCheck, PackageOpen, ThumbsUp, TriangleAlert, Truck, ClipboardList, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Empty, Loaded, LoadMore, PageHeader } from "@/components/common";
import { PushSettings } from "@/components/push";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, attempt, refresh, timeAgo, usePages } from "@/lib/client";
import type { Notification } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICON: Record<string, [LucideIcon, string]> = {
  request: [ClipboardList, "text-primary"], approved: [ThumbsUp, "text-primary"], rejected: [CircleX, "text-out"], sending: [Truck, "text-[#5434b8]"],
  received: [PackageOpen, "text-[#0d5f6b]"], stocked: [PackageCheck, "text-ok"], low: [TriangleAlert, "text-low"], out: [CircleX, "text-out"],
};

export default function NotificationsPage() {
  const router = useRouter();
  const pages = usePages<Notification>("/api/notifications");
  const unread = pages.rows?.some((n) => !n.read);
  return (
    <>
      <PageHeader title={t("Notifications")} action={unread && <Button variant="outline" size="sm" onClick={() => attempt(() => api("POST", "/api/notifications", { id: null }), t("All marked as read"))}><CheckCheck />{t("Mark all as read")}</Button>} />
      <PushSettings />
      <Card className="overflow-hidden">
        <Loaded data={pages.rows} error={pages.error} retry={pages.retry} empty={<Empty icon={Bell} title={t("No notifications yet")}>{t("Request updates and stock alerts will appear here.")}</Empty>}>
          {(rows) => (
            <>
              <ul className="divide-y">
                {rows.map((n) => {
                  const [Icon, color] = ICON[n.kind] ?? [Bell, "text-primary"];
                  return (
                    <li key={n.id}>
                      <button type="button" className={cn("flex w-full gap-3.5 px-4 py-3.5 text-left hover:bg-background sm:px-5", !n.read && "bg-primary-soft/60")} onClick={() => {
                        if (!n.read) void api("POST", "/api/notifications", { id: n.id }).then(refresh).catch(() => {});
                        router.push(n.link);
                      }}>
                        <Icon className={cn("mt-0.5 size-5 shrink-0", color)} aria-hidden />
                        <span className="min-w-0 flex-1"><span className={cn("block", n.read ? "font-medium" : "font-bold")}>{n.title}</span><span className="block text-[15px]">{n.body}</span><span className="text-sm text-muted-foreground">{timeAgo(n.createdAt)}</span></span>
                        {!n.read && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-primary" aria-label={t("Unread")} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <LoadMore more={pages.more} busy={pages.loadingMore} onClick={pages.loadMore} />
            </>
          )}
        </Loaded>
      </Card>
    </>
  );
}
