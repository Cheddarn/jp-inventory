import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { m, translate, type Lang } from "@/lib/i18n";
import { isManagement, stockStatus, type Notification, type StockStatus } from "@/lib/types";
import { col, db, iso, now } from "./firebase";
import type { Writer } from "./logs";
import { outboxes } from "./outbox";
import { pageQuery } from "./paging";

export interface Recipient { id: string; management: boolean; departmentId: string | null }

/** Read before a transaction starts; the messages themselves are written inside it. */
export async function activeRecipients(): Promise<Recipient[]> {
  const snap = await col.users().where("active", "==", true).get();
  return snap.docs.map((d) => ({
    id: d.id, management: isManagement(d.get("role")), departmentId: isManagement(d.get("role")) ? null : d.get("departmentId"),
  }));
}
export const management = (r: Recipient[]) => r.filter((x) => x.management);
export const inDepartments = (r: Recipient[], ids: string[]) => r.filter((x) => x.departmentId && ids.includes(x.departmentId));

export function notify(w: Writer, to: Recipient[], n: { title: string; body: string; link: string; kind: string }, exceptUserId?: string) {
  const at = now();
  for (const r of to) {
    if (r.id === exceptUserId) continue;
    const ref = col.notifications().doc();
    w.set(ref, { ...n, userId: r.id, read: false, createdAt: at, userKey: `${r.id}_${iso(at)}_${ref.id}` });
    outboxes.get(w)?.push({ userId: r.id, title: n.title, body: n.body, link: n.link });
  }
}

const RANK: Record<StockStatus, number> = { IN_STOCK: 0, LOW_STOCK: 1, OUT_OF_STOCK: 2 };

/** Sends one alert when an item crosses into a worse status. An item that stays low stays quiet. */
export function notifyIfLower(
  w: Writer, recipients: Recipient[],
  item: { id: string; name: string; unit: string; departmentIds: string[] },
  before: { quantity: number; minStock: number }, after: { quantity: number; minStock: number },
) {
  const from = stockStatus(before.quantity, before.minStock);
  const to = stockStatus(after.quantity, after.minStock);
  if (RANK[to] <= RANK[from]) return;
  const out = to === "OUT_OF_STOCK";
  notify(w, [...management(recipients), ...inDepartments(recipients, item.departmentIds)], {
    title: out ? m("{item} is out of stock", { item: item.name }) : m("{item} is running low", { item: item.name }),
    body: out ? "None left. Request a restock." : m("{a} left, minimum is {n}.", { a: { q: after.quantity, u: item.unit }, n: after.minStock }),
    link: `/inventory/${item.id}`, kind: out ? "out" : "low",
  });
}

const toNotification = (l: Lang) => (id: string, d: DocumentData): Notification => ({
  id, title: translate(l, d.title), body: translate(l, d.body), link: d.link, kind: d.kind, read: d.read, createdAt: iso(d.createdAt),
});

export const listNotifications = (userId: string, cursor: string | null, l: Lang) =>
  pageQuery({ collection: col.notifications(), key: "userKey", prefix: `${userId}_`, cursor, map: toNotification(l) });

export async function unreadCount(userId: string) {
  const snap = await col.notifications().where("userId", "==", userId).where("read", "==", false).count().get();
  return snap.data().count;
}

/** Marks one notification, or all of the user's, as read. Other people's are never touched. */
export async function markRead(userId: string, id: string | null) {
  if (id) {
    const ref = col.notifications().doc(id);
    const doc = await ref.get();
    if (doc.exists && doc.get("userId") === userId) await ref.update({ read: true });
    return;
  }
  for (;;) {
    const snap = await col.notifications().where("userId", "==", userId).where("read", "==", false).limit(400).get();
    if (snap.empty) return;
    const batch = db().batch();
    snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
    await batch.commit();
    if (snap.size < 400) return;
  }
}
