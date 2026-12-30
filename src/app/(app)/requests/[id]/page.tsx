"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Loaded, PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Photo, PhotoStrip } from "@/components/photos";
import { RequestActions, useRequestActions } from "@/components/request-parts";
import { RequestBadge, RequestTrack, StockBadge, StockGauge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/form";
import { amount, api, formatDate, formatDateTime, formatNumber, refresh, useApi, useSubmit } from "@/lib/client";
import { internalNoteSchema } from "@/lib/schemas";
import { ROLE_LABEL, type Item, type RestockRequest } from "@/lib/types";

interface Detail { request: RestockRequest; item: Item | null }

export default function RequestPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, mutate } = useApi<Detail>(`/api/requests/${id}`, { refreshInterval: 60_000 });
  return <Loaded data={data} error={error} retry={mutate}>{(d) => <View {...d} />}</Loaded>;
}

/** Tells each person what happens next, so nobody has to know the workflow by heart. */
function nextStep(r: RestockRequest, own: boolean): string {
  const dept = t(r.departmentName);
  switch (r.status) {
    case "PENDING": return own ? t("Waiting for the Manager to review it.") : t("{dept} is waiting for your decision.", { dept });
    case "APPROVED": return own ? t("The Manager is preparing the items.") : t("Mark it as sending when the items leave.");
    case "SENDING": return own ? t("The items are on the way. Confirm when they arrive.") : t("{dept} will confirm when the items arrive.", { dept });
    case "RECEIVED": return own ? t("Put the items away, then mark them as stocked.") : t("{dept} will mark the items as stocked.", { dept });
    case "STOCKED": return t("{a} added to inventory.", { a: amount(r.quantityReceived ?? 0, r.unit) });
    case "REJECTED": return t("Reason: {reason}", { reason: r.rejectionReason });
  }
}

function View({ request: r, item }: Detail) {
  const { me, isStaff } = useMeta();
  const actions = useRequestActions(r);
  const own = isStaff && me.departmentId === r.departmentId;
  const facts: [string, React.ReactNode][] = [
    [t("Requested"), amount(r.quantityRequested, r.unit)], [t("Stock at request"), amount(r.stockAtRequest, r.unit)], [t("Minimum level"), formatNumber(r.minStock)],
    [t("Department"), t(r.departmentName)], [t("Requested by"), r.requestedByName], [t("Date"), formatDateTime(r.createdAt)],
  ];
  return (
    <>
      <PageHeader back={{ href: "/requests", label: isStaff ? "Department requests" : "Restock requests" }} title={r.itemName} description={r.code} />
      <div className="grid gap-5 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="grid gap-5">
          <Card className="grid gap-5 p-4 sm:p-5">
            <RequestTrack status={r.status} />
            <p className="text-center font-medium">{nextStep(r, own)}</p>
            {actions.length > 0 && <div className="sm:[&>div]:justify-center"><RequestActions request={r} /></div>}
          </Card>
          <Card className="grid gap-5 p-4 sm:p-5">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{t(k)}</dt><dd className="nums font-medium">{v}</dd></div>)}</dl>
            {r.reason && <div><h2 className="text-sm text-muted-foreground">{t("Reason")}</h2><p className="max-w-[70ch] whitespace-pre-line">{r.reason}</p></div>}
            <PhotoStrip photos={r.photos} />
          </Card>
          {r.quantityReceived !== null && (
            <Card className="grid gap-4 p-4 sm:p-5">
              <h2 className="text-[17px] font-bold">{t("Delivery")}</h2>
              <p>{t("{a} received on {date}.", { a: amount(r.quantityReceived, r.unit), date: formatDate(r.receivedOn!) })}{" "}
                {r.discrepancy === 0 ? t("This matches the request.") : <span className="font-semibold text-low">{t(r.discrepancy! < 0 ? "{a} fewer than requested." : "{a} more than requested.", { a: amount(Math.abs(r.discrepancy!), r.unit) })}</span>}</p>
              {r.receivingNotes && <p className="max-w-[70ch] whitespace-pre-line text-muted-foreground">{r.receivingNotes}</p>}
              <PhotoStrip photos={r.receivedPhotos} />
            </Card>
          )}
          {r.internalNotes && <InternalNotes request={r} />}
        </div>
        <div className="grid gap-5">
          <Card className="grid gap-3 p-4 sm:p-5">
            <h2 className="text-[17px] font-bold">{t("Stock now")}</h2>
            {item ? (
              <Link href={`/inventory/${item.id}`} className="grid gap-3 hover:text-primary">
                <span className="flex items-center gap-3"><Photo id={item.photoId} alt={item.name} className="size-14" /><span className="flex flex-1 items-center justify-between gap-2"><span className="nums"><strong className="text-2xl">{formatNumber(item.quantity)}</strong> {t(item.unit).toLowerCase()}</span><StockBadge status={item.status} /></span></span>
                <StockGauge item={item} showLabels />
              </Link>
            ) : <p className="text-muted-foreground">{t("This item has been deleted from inventory.")}</p>}
          </Card>
          <Card>
            <CardHeader title={t("History")} />
            <ol className="grid gap-0 px-4 pb-4 sm:px-5">
              {[...r.history].reverse().map((h, i, all) => (
                <li key={h.at + h.status} className="relative grid gap-1 pb-5 pl-6 last:pb-1">
                  {i < all.length - 1 && <span className="absolute top-4 bottom-0 left-[5px] w-0.5 bg-border" />}
                  <span className="absolute top-2 left-0 size-3 rounded-full border-2 border-primary bg-card" />
                  <span><RequestBadge status={h.status} /></span>
                  <span className="text-[15px]">{h.userName} <span className="text-muted-foreground">({t(ROLE_LABEL[h.role])})</span></span>
                  <span className="text-sm text-muted-foreground">{formatDateTime(h.at)}</span>
                  {h.note && <span className="text-[15px] whitespace-pre-line">{h.note}</span>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}

function InternalNotes({ request: r }: { request: RestockRequest }) {
  const [note, setNote] = useState("");
  const { busy, errors, submit } = useSubmit();
  return (
    <Card className="grid gap-4 p-4 sm:p-5">
      <div><h2 className="text-[17px] font-bold">{t("Internal notes")}</h2><p className="text-sm text-muted-foreground">{t("Only Admin and Manager can see these")}</p></div>
      {r.internalNotes!.map((n) => <div key={n.at}><p className="whitespace-pre-line">{n.note}</p><p className="text-sm text-muted-foreground">{n.userName}, {formatDateTime(n.at)}</p></div>)}
      <form className="grid gap-3" onSubmit={async (e) => {
        e.preventDefault();
        if (await submit(internalNoteSchema, { note }, (d) => api("POST", `/api/requests/${r.id}/notes`, d))) { setNote(""); toast.success(t("Note added")); await refresh(); }
      }}>
        <Field label={t("Add a note")} error={errors.note}>{(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <Button type="submit" variant="outline" size="sm" busy={busy} className="justify-self-start">{t("Add note")}</Button>
      </form>
    </Card>
  );
}
