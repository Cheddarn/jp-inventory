"use client";
import { Loaded, PageHeader } from "@/components/common";
import { RequestActions, RequestRow } from "@/components/request-parts";
import { Card, CardHeader } from "@/components/ui/card";
import { useApi } from "@/lib/client";
import type { RestockRequest } from "@/lib/types";

export default function DeliveriesPage() {
  const open = useApi<RestockRequest[]>("/api/requests?open=1", { refreshInterval: 60_000 });
  return (
    <>
      <PageHeader title="Sending and deliveries" description="Send approved items and follow them until the department has them on the shelf." />
      <div className="grid gap-5">
        {([["APPROVED", "Ready to send", "No approved requests are waiting."], ["SENDING", "On the way", "Nothing is on the way right now."], ["RECEIVED", "Received by the department", "Nothing is waiting to be stocked."]] as const).map(([status, title, empty]) => (
          <Card key={status}>
            <CardHeader title={title} />
            <Loaded data={open.data?.filter((r) => r.status === status)} error={open.error} retry={open.mutate} rows={2} empty={<p className="px-4 pb-5 text-muted-foreground sm:px-5">{empty}</p>}>
              {(rows) => <ul className="divide-y">{rows.map((r) => <RequestRow key={r.id} request={r} action={status === "APPROVED" ? <RequestActions request={r} size="sm" /> : undefined} />)}</ul>}
            </Loaded>
          </Card>
        ))}
      </div>
    </>
  );
}
