"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { amount, api, refresh, timeAgo, today, useSubmit } from "@/lib/client";
import { transitionSchema } from "@/lib/schemas";
import { round2, TRANSITIONS, type RequestAction, type RestockRequest } from "@/lib/types";
import { useMeta } from "./meta";
import { Photo, PhotoPicker, uploadAll, type PickedPhoto } from "./photos";
import { RequestBadge } from "./stock";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, QuantityInput, Textarea, toNumber } from "./ui/form";

export function RequestRow({ request: r, action }: { request: RestockRequest; action?: React.ReactNode }) {
  const { isStaff } = useMeta();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <Link href={`/requests/${r.id}`} className="group flex min-w-0 flex-1 basis-64 items-start gap-3.5">
        <Photo id={r.itemPhotoId} alt="" className="size-13 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2"><span className="line-clamp-2 leading-snug font-semibold group-hover:text-primary">{r.itemName}</span><RequestBadge status={r.status} /></span>
          <span className="mt-0.5 block text-[15px]"><span className="nums">{t(r.quantityReceived !== null ? "{a} received" : "{a} requested", { a: amount(r.quantityReceived ?? r.quantityRequested, r.unit) })}</span>{isStaff ? "" : `, ${t(r.departmentName)}`}</span>
          <span className="block text-sm text-muted-foreground">{r.code}, {r.requestedByName.split(" ")[0]}, {timeAgo(r.updatedAt)}</span>
        </span>
      </Link>
      {action && <div className="w-full sm:w-auto [&>button]:w-full">{action}</div>}
    </li>
  );
}

const COPY: Record<RequestAction, { button: string; title: string; done: string }> = {
  approve: { button: t("Approve"), title: t("Approve request"), done: t("Request approved") },
  reject: { button: t("Reject"), title: t("Reject request"), done: t("Request rejected") },
  send: { button: t("Mark as sending"), title: t("Mark as sending"), done: t("Marked as sending") },
  receive: { button: t("Confirm received"), title: t("Confirm received items"), done: t("Receipt confirmed") },
  stock: { button: t("Mark stocked"), title: t("Add to stock"), done: t("Added to stock") },
};

/** The actions this person may take on this request right now. The server checks again. */
export function useRequestActions(r: Pick<RestockRequest, "status" | "departmentId">): RequestAction[] {
  const { isManagement, me } = useMeta();
  return (Object.keys(TRANSITIONS) as RequestAction[]).filter((a) => {
    const t = TRANSITIONS[a];
    return t.from === r.status && (t.by === "management" ? isManagement : me.departmentId === r.departmentId);
  });
}

export function RequestActions({ request, size }: { request: RestockRequest; size?: "sm" }) {
  const actions = useRequestActions(request);
  const [open, setOpen] = useState<RequestAction | null>(null);
  if (!actions.length) return null;
  return (
    <>
      <div className="flex w-full flex-row-reverse justify-end gap-2.5 [&>button]:flex-1 sm:[&>button]:flex-none">
        {actions.map((a) => <Button key={a} size={size} variant={a === "reject" ? "outline" : "default"} className={a === "reject" ? "text-out" : ""} onClick={() => setOpen(a)}>{COPY[a].button}</Button>)}
      </div>
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)} title={open ? COPY[open].title : ""} description={`${request.code}, ${request.itemName}`}>
        {open && <TransitionForm request={request} action={open} onDone={() => setOpen(null)} />}
      </Dialog>
    </>
  );
}

function TransitionForm({ request: r, action, onDone }: { request: RestockRequest; action: RequestAction; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [quantity, setQuantity] = useState(String(r.quantityRequested));
  const [receivedOn, setReceivedOn] = useState(today);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const { busy, errors, submit } = useSubmit();
  const n = toNumber(quantity);
  const gap = Number.isNaN(n) ? 0 : round2(n - r.quantityRequested);
  const dept = t(r.departmentName), asked = amount(r.quantityRequested, r.unit);
  const management = TRANSITIONS[action].by === "management";

  return (
    <form className="grid gap-5" onSubmit={async (e) => {
      e.preventDefault();
      const data = management ? { action, note, internalNote } : action === "receive" ? { action, note, quantityReceived: n, receivedOn, photos: [] } : { action, note };
      const ok = await submit(transitionSchema, data, async (d) => {
        const body = d.action === "receive" ? { ...d, photos: await uploadAll(photos) } : d;
        await api("POST", `/api/requests/${r.id}`, body);
      });
      if (ok) { toast.success(COPY[action].done); onDone(); await refresh(); }
    }}>
      {action === "approve" && <p>{t("{dept} asked for {a}. Stock doesn't change until they confirm it is on the shelf.", { dept, a: asked })}</p>}
      {action === "send" && <p>{t("{dept} will be told that {a} is on the way.", { dept, a: asked })}</p>}
      {action === "stock" && <p>{t("This adds {a} of {item} to your inventory and closes the request.", { a: amount(r.quantityReceived ?? 0, r.unit), item: r.itemName })}</p>}
      {action === "receive" && (
        <>
          <Field label={t("Quantity that arrived")} error={errors.quantityReceived}
            hint={gap === 0 ? t("Matches the {a} requested", { a: asked }) : <span className="font-medium text-low">{t(gap < 0 ? "{a} fewer than requested." : "{a} more than requested.", { a: amount(Math.abs(gap), r.unit) })} {t("This difference will be recorded.")}</span>}>
            {(p) => <QuantityInput {...p} value={quantity} onChange={setQuantity} unit={r.unit} min={1} />}
          </Field>
          <Field label={t("Date received")} error={errors.receivedOn}>{(p) => <Input {...p} type="date" value={receivedOn} max={today()} onChange={(e) => setReceivedOn(e.target.value)} />}</Field>
          <div className="grid gap-1.5"><span className="text-[15px] font-semibold">{t("Photos of the items")}{" "}<span className="font-normal text-muted-foreground">{t("(optional)")}</span></span><PhotoPicker value={photos} onChange={setPhotos} kinds={["received"]} /></div>
        </>
      )}
      <Field label={action === "reject" ? t("Reason") : management ? t("Message to the department") : t("Notes")} optional={action !== "reject"} error={errors.note}
        hint={action === "reject" ? t("{dept} will see this", { dept }) : undefined}>
        {(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {management && (
        <Field label={t("Internal note")} optional error={errors.internalNote} hint={t("Only Admin and Manager can see this")}>
          {(p) => <Textarea {...p} rows={2} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} />}
        </Field>
      )}
      <Button type="submit" busy={busy} variant={action === "reject" ? "destructive" : "default"}>{action === "reject" ? t("Reject request") : COPY[action].button}</Button>
    </form>
  );
}
