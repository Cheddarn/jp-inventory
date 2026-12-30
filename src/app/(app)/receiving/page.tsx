"use client";
import { t } from "@/lib/i18n";
import { PackageOpen } from "lucide-react";
import { Empty, Loaded, LoadMore, PageHeader } from "@/components/common";
import { RequestActions, RequestRow } from "@/components/request-parts";
import { Card, CardHeader } from "@/components/ui/card";
import { useApi, usePages } from "@/lib/client";
import type { RestockRequest } from "@/lib/types";

export default function ReceivingPage() {
  const open = useApi<RestockRequest[]>("/api/requests?open=1", { refreshInterval: 60_000 });
  const done = usePages<RestockRequest>("/api/requests?status=STOCKED");
  const list = (status: string) => open.data?.filter((r) => r.status === status);
  return (
    <>
      <PageHeader title={t("Received items")} description={t("Confirm what arrived, then mark it as stocked once it is on the shelf.")} />
      <div className="grid gap-5">
        {([["SENDING", t("On the way"), t("Nothing is on the way right now.")], ["RECEIVED", t("Received, not on the shelf yet"), t("Nothing is waiting to be put away.")]] as const).map(([status, title, empty]) => (
          <Card key={status}>
            <CardHeader title={title} />
            <Loaded data={list(status)} error={open.error} retry={open.mutate} rows={2} empty={<p className="px-4 pb-5 text-muted-foreground sm:px-5">{empty}</p>}>
              {(rows) => <ul className="divide-y">{rows.map((r) => <RequestRow key={r.id} request={r} action={<RequestActions request={r} size="sm" />} />)}</ul>}
            </Loaded>
          </Card>
        ))}
        <Card>
          <CardHeader title={t("Stocked")} />
          <Loaded data={done.rows} error={done.error} retry={done.retry} empty={<Empty icon={PackageOpen} title={t("No completed deliveries yet")} />}>
            {(rows) => <><ul className="divide-y">{rows.map((r) => <RequestRow key={r.id} request={r} />)}</ul><LoadMore more={done.more} busy={done.loadingMore} onClick={done.loadMore} /></>}
          </Loaded>
        </Card>
      </div>
    </>
  );
}
