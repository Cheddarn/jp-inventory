import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import type { z } from "zod";
import type { newRequestSchema, transitionSchema } from "@/lib/schemas";
import { m } from "@/lib/i18n";
import {
  isManagement, isStaff, REQUEST_LABEL, round2, TRANSITIONS, type RequestStatus, type RestockRequest,
} from "@/lib/types";
import type { Actor } from "./auth";
import { listDepartments } from "./departments";
import { AppError, forbidden, notFound } from "./errors";
import { col, db, iso, now } from "./firebase";
import { actingDepartment, canSee, checkAmount, toItem, writeQuantity } from "./inventory";
import { addLog } from "./logs";
import { activeRecipients, inDepartments, management, notify } from "./notifications";
import { pageQuery } from "./paging";
import { attachPhotos, checkPhotos } from "./photos";
import { transact } from "./push";
import { affects } from "./realtime";

export function toRequest(id: string, d: DocumentData, actor: Pick<Actor, "role">): RestockRequest {
  const r: RestockRequest = {
    id, code: d.code, itemId: d.itemId, itemName: d.itemName, itemSku: d.itemSku, itemPhotoId: d.itemPhotoId ?? null,
    unit: d.unit, departmentId: d.departmentId, departmentName: d.departmentName, stockAtRequest: d.stockAtRequest,
    minStock: d.minStock, quantityRequested: d.quantityRequested, reason: d.reason, photos: d.photos ?? [],
    requestedBy: d.requestedBy, requestedByName: d.requestedByName, status: d.status, rejectionReason: d.rejectionReason ?? "",
    quantityReceived: d.quantityReceived ?? null, discrepancy: d.discrepancy ?? null, receivingNotes: d.receivingNotes ?? "",
    receivedOn: d.receivedOn ?? null, receivedPhotos: d.receivedPhotos ?? [],
    history: (d.history ?? []).map((h: DocumentData) => ({ ...h, at: iso(h.at) })),
    createdAt: iso(d.createdAt), updatedAt: iso(d.updatedAt),
  };
  if (isManagement(actor.role)) {
    r.internalNotes = (d.internalNotes ?? []).map((n: DocumentData) => ({ userName: n.userName, note: n.note, at: iso(n.at) }));
  }
  return r;
}

export async function createRequest(actor: Actor, input: z.infer<typeof newRequestSchema>) {
  if (actor.role === "manager") throw forbidden("Departments submit restock requests. You can ask them to from the Low Stock page.");
  const [recipients, departments] = await Promise.all([activeRecipients(), listDepartments()]);
  const ref = col.requests().doc(input.opId);
  const counterRef = col.system().doc("request_counter");
  return transact(async (tx) => {
    const [existing, itemDoc, counter] = await Promise.all([tx.get(ref), tx.get(col.items().doc(input.itemId)), tx.get(counterRef)]);
    if (existing.exists) {
      if (existing.get("requestedBy") !== actor.id) throw forbidden();
      return { id: ref.id, code: existing.get("code") as string };
    }
    if (!itemDoc.exists) throw notFound("Item");
    const item = toItem(itemDoc.id, itemDoc.data()!);
    if (!canSee(actor, item.departmentIds)) throw forbidden("This item belongs to another department.");
    const departmentId = actingDepartment(actor, item, input.departmentId);
    checkAmount(item.unit, input.quantityRequested, "quantityRequested");
    await checkPhotos(tx, actor, input.photos, ["request", "damaged", "empty"]);

    const departmentName = departments.find((d) => d.id === departmentId)?.name ?? "";
    const number = ((counter.get("value") as number | undefined) ?? 0) + 1;
    const code = `RR-${String(number).padStart(5, "0")}`;
    const at = now();
    affects(departmentId);
    tx.set(counterRef, { value: number });
    tx.create(ref, {
      code, itemId: item.id, itemName: item.name, itemSku: item.sku, itemPhotoId: item.photoId, unit: item.unit,
      departmentId, departmentName, stockAtRequest: item.quantity, minStock: item.minStock,
      quantityRequested: input.quantityRequested, reason: input.reason, photos: input.photos,
      requestedBy: actor.id, requestedByName: actor.name, status: "PENDING" satisfies RequestStatus,
      open: true, openDepartment: departmentId, internalNotes: [],
      history: [{ status: "PENDING", userId: actor.id, userName: actor.name, role: actor.role, at, note: input.reason }],
      createdAt: at, updatedAt: at, sortKey: `${iso(at)}_${ref.id}`, departmentKey: `${departmentId}_${iso(at)}_${ref.id}`,
    });
    attachPhotos(tx, input.photos, [departmentId]);
    const link = `/requests/${ref.id}`;
    notify(tx, management(recipients), {
      title: m("New request {code}", { code }),
      body: m("{dept} needs {a} of {item}.", { dept: { t: departmentName }, a: { q: input.quantityRequested, u: item.unit }, item: item.name }), link, kind: "request",
    }, actor.id);
    addLog(tx, actor, "request.submitted", ref.id, m("{code}: requested {a} of {item}", { code, a: { q: input.quantityRequested, u: item.unit }, item: item.name }));
    return { id: ref.id, code };
  });
}

const TITLE: Record<RequestStatus, string> = {
  PENDING: "{code} is pending", APPROVED: "{code} is approved", REJECTED: "{code} is rejected",
  SENDING: "{code} is sending", RECEIVED: "{code} is received", STOCKED: "{code} is stocked",
};

/**
 * Moves a request one step along PENDING > APPROVED/REJECTED > SENDING > RECEIVED > STOCKED.
 * The status check, permission check, stock change, history, log and notifications all
 * happen in one transaction: either every part is saved or none is.
 */
export async function transitionRequest(actor: Actor, id: string, input: z.infer<typeof transitionSchema>) {
  const rule = TRANSITIONS[input.action];
  if (rule.by === "management" && !isManagement(actor.role)) throw forbidden("Only an Admin or Manager can do this.");
  if (rule.by === "department" && !isStaff(actor.role)) {
    throw forbidden("Only the department that made the request can confirm its delivery.");
  }
  const recipients = await activeRecipients();
  const ref = col.requests().doc(id);
  return transact(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw notFound("Request");
    const r = toRequest(id, doc.data()!, actor);
    if (rule.by === "department" && r.departmentId !== actor.departmentId) {
      throw forbidden("Only the department that made the request can confirm its delivery.");
    }
    if (r.status !== rule.from) {
      throw new AppError(409, m("{code} already has the status {status}. Reload to see the latest.", { code: r.code, status: { t: REQUEST_LABEL[r.status] } }));
    }
    const dept = { t: r.departmentName };
    const about = (n: number) => ({ a: { q: n, u: r.unit }, item: r.itemName });
    const at = now();
    const update: DocumentData = { status: rule.to, updatedAt: at };
    let body = "";
    let log = "";

    if (input.action === "stock") {
      const itemRef = col.items().doc(r.itemId);
      const itemDoc = await tx.get(itemRef);
      if (!itemDoc.exists) throw notFound("Item");
      const item = toItem(itemDoc.id, itemDoc.data()!);
      writeQuantity(tx, actor, item, {
        movementId: `restock_${id}`, type: "RESTOCK", newQuantity: round2(item.quantity + r.quantityReceived!),
        departmentId: r.departmentId, departmentName: r.departmentName, notes: input.note || m("Restock request {code}", { code: r.code }),
        transactionDate: iso(at).slice(0, 10), requestId: id,
      }, recipients);
      update.open = false;
      update.openDepartment = null;
      body = m("{dept} added {a} of {item} to stock.", { dept, ...about(r.quantityReceived!) });
      log = m("{code}: stocked {a} of {item}", { code: r.code, ...about(r.quantityReceived!) });
    } else if (input.action === "receive") {
      checkAmount(r.unit, input.quantityReceived, "quantityReceived");
      await checkPhotos(tx, actor, input.photos, ["received"]);
      attachPhotos(tx, input.photos, [r.departmentId]);
      const discrepancy = round2(input.quantityReceived - r.quantityRequested);
      Object.assign(update, {
        quantityReceived: input.quantityReceived, discrepancy, receivingNotes: input.note,
        receivedOn: input.receivedOn, receivedPhotos: input.photos,
      });
      body = m(
        discrepancy === 0 ? "{dept} received {a} of {item}." : discrepancy < 0 ? "{dept} received {a} of {item}, {gap} fewer than requested." : "{dept} received {a} of {item}, {gap} more than requested.",
        { dept, ...about(input.quantityReceived), gap: Math.abs(discrepancy) },
      );
      log = m("{code}: received {n} of {total} requested", { code: r.code, n: input.quantityReceived, total: r.quantityRequested });
    } else {
      if (input.action === "reject") {
        Object.assign(update, { rejectionReason: input.note, open: false, openDepartment: null });
        body = m("{a} of {item}. Reason: {reason}", { ...about(r.quantityRequested), reason: input.note });
        log = m("{code}: rejected. {reason}", { code: r.code, reason: input.note });
      } else {
        body = m(input.action === "approve" ? "{a} of {item} will be prepared." : "{a} of {item} is on the way.", about(r.quantityRequested));
        log = m(input.action === "approve" ? "{code}: approved" : "{code}: marked as sending", { code: r.code });
      }
      if (input.internalNote) {
        update.internalNotes = [...(doc.get("internalNotes") ?? []), { userId: actor.id, userName: actor.name, at, note: input.internalNote }];
      }
    }

    update.history = [
      ...(doc.get("history") ?? []),
      { status: rule.to, userId: actor.id, userName: actor.name, role: actor.role, at, note: input.note },
    ];
    affects(r.departmentId);
    tx.update(ref, update);
    const everyone = [...inDepartments(recipients, [r.departmentId]), ...(rule.by === "department" ? management(recipients) : [])];
    notify(tx, everyone, {
      title: m(TITLE[rule.to], { code: r.code }), body, link: `/requests/${id}`, kind: rule.to.toLowerCase(),
    }, actor.id);
    addLog(tx, actor, `request.${rule.to.toLowerCase()}`, id, log);
    return { status: rule.to };
  });
}

export async function addInternalNote(actor: Actor, id: string, note: string) {
  const ref = col.requests().doc(id);
  await db().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw notFound("Request");
    affects(doc.get("departmentId"));
    tx.update(ref, { internalNotes: [...(doc.get("internalNotes") ?? []), { userId: actor.id, userName: actor.name, at: now(), note }] });
    addLog(tx, actor, "request.note", id, m("{code}: added an internal note", { code: doc.get("code") }));
  });
}

export async function getRequest(actor: Actor, id: string) {
  const doc = await col.requests().doc(id).get();
  if (!doc.exists) throw notFound("Request");
  const request = toRequest(id, doc.data()!, actor);
  if (!canSee(actor, [request.departmentId])) throw forbidden("This request belongs to another department.");
  const itemDoc = await col.items().doc(request.itemId).get();
  return { request, item: itemDoc.exists ? toItem(itemDoc.id, itemDoc.data()!) : null };
}

/** Requests still in progress. There are never many, so they load in one go. */
export async function listOpenRequests(actor: Actor): Promise<RestockRequest[]> {
  const q = isManagement(actor.role)
    ? col.requests().where("open", "==", true)
    : col.requests().where("openDepartment", "==", actor.departmentId);
  return (await q.get()).docs.map((d) => toRequest(d.id, d.data(), actor)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function listRequestHistory(actor: Actor, q: { cursor: string | null; status?: string; departmentId?: string; search?: string }) {
  const departmentId = isStaff(actor.role) ? actor.departmentId! : q.departmentId;
  return pageQuery({
    collection: col.requests(), cursor: q.cursor, map: (id, d) => toRequest(id, d, actor),
    key: departmentId ? "departmentKey" : "sortKey", prefix: departmentId ? `${departmentId}_` : "",
    filter: (r) =>
      (!q.status || r.status === q.status) &&
      (!q.search || `${r.code} ${r.itemName} ${r.requestedByName}`.toLowerCase().includes(q.search.toLowerCase())),
  });
}
