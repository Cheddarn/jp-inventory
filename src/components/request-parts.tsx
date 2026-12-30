"use client";
import { ChevronRight } from "lucide-react";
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
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3.5 sm:px-5">
      <Link href={`/requests/${r.id}`} className="group flex min-w-0 flex-1 basis-64 items-center gap-3">
        <Photo id={r.itemPhotoId} alt={r.itemName} className="size-14 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold group-hover:text-primary">{r.itemName}</span>
          <span className="block text-[15px]"><span className="nums">{amount(r.quantityReceived ?? r.quantityRequested, r.unit)}</span> {r.quantityReceived !== null ? "received" : "requested"}</span>
          <span className="block truncate text-sm text-muted-foreground">{r.code}, {r.departmentName}, {timeAgo(r.updatedAt)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1"><RequestBadge status={r.status} />{!action && <ChevronRight className="hidden size-5 text-muted-foreground sm:block" aria-hidden />}</span>
      </Link>
      {action && <div className="w-full sm:w-auto [&>button]:w-full">{action}</div>}
    </li>
  );
}

const COPY: Record<RequestAction, { button: string; title: string; done: string }> = {
  approve: { button: "Approve", title: "Approve request", done: "Request approved" },
  reject: { button: "Reject", title: "Reject request", done: "Request rejected" },
  send: { button: "Mark as sending", title: "Mark as sending", done: "Marked as sending" },
  receive: { button: "Confirm received", title: "Confirm received items", done: "Receipt confirmed" },
  stock: { button: "Mark stocked", title: "Add to stock", done: "Added to stock" },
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
      {action === "approve" && <p>{r.departmentName} asked for <strong className="nums">{amount(r.quantityRequested, r.unit)}</strong>. Stock doesn&apos;t change until they confirm it is on the shelf.</p>}
      {action === "send" && <p>{r.departmentName} will be told that <strong className="nums">{amount(r.quantityRequested, r.unit)}</strong> {r.quantityRequested === 1 ? "is" : "are"} on the way.</p>}
      {action === "stock" && <p>This adds <strong className="nums">{amount(r.quantityReceived ?? 0, r.unit)}</strong> of {r.itemName} to your inventory and closes the request.</p>}
      {action === "receive" && (
        <>
          <Field label="Quantity that arrived" error={errors.quantityReceived}
            hint={gap === 0 ? `Matches the ${amount(r.quantityRequested, r.unit)} requested` : <span className="font-medium text-low">{amount(Math.abs(gap), r.unit)} {gap < 0 ? "fewer" : "more"} than requested. This difference will be recorded.</span>}>
            {(p) => <QuantityInput {...p} value={quantity} onChange={setQuantity} unit={r.unit} min={1} />}
          </Field>
          <Field label="Date received" error={errors.receivedOn}>{(p) => <Input {...p} type="date" value={receivedOn} max={today()} onChange={(e) => setReceivedOn(e.target.value)} />}</Field>
          <div className="grid gap-1.5"><span className="text-[15px] font-semibold">Photos of the items <span className="font-normal text-muted-foreground">(optional)</span></span><PhotoPicker value={photos} onChange={setPhotos} kinds={["received"]} /></div>
        </>
      )}
      <Field label={action === "reject" ? "Reason" : management ? "Message to the department" : "Notes"} optional={action !== "reject"} error={errors.note}
        hint={action === "reject" ? `${r.departmentName} will see this` : undefined}>
        {(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {management && (
        <Field label="Internal note" optional error={errors.internalNote} hint="Only Admin and Manager can see this">
          {(p) => <Textarea {...p} rows={2} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} />}
        </Field>
      )}
      <Button type="submit" busy={busy} variant={action === "reject" ? "destructive" : "default"}>{action === "reject" ? "Reject request" : COPY[action].button}</Button>
    </form>
  );
}
