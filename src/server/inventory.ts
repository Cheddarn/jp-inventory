import "server-only";
import type { DocumentData, Transaction } from "firebase-admin/firestore";
import type { z } from "zod";
import type { itemSchema, movementSchema, newItemSchema } from "@/lib/schemas";
import { m } from "@/lib/i18n";
import {
  allowsDecimals, isManagement, isStaff, round2, stockStatus, type Item, type Movement, type MovementType,
} from "@/lib/types";
import type { Actor } from "./auth";
import { listCategories, listDepartments } from "./departments";
import { AppError, forbidden, invalid, notFound } from "./errors";
import { col, db, iso, now } from "./firebase";
import { addLog } from "./logs";
import { activeRecipients, inDepartments, notify, notifyIfLower } from "./notifications";
import { pageQuery } from "./paging";
import { attachPhotos, checkPhotos, deletePhoto } from "./photos";
import { commit, transact } from "./push";
import { affects } from "./realtime";

export function toItem(id: string, d: DocumentData): Item {
  return {
    id, name: d.name, sku: d.sku, categoryId: d.categoryId, description: d.description, quantity: d.quantity,
    minStock: d.minStock, unit: d.unit, departmentIds: d.departmentIds, location: d.location, photoId: d.photoId ?? null,
    status: stockStatus(d.quantity, d.minStock), createdAt: iso(d.createdAt), updatedAt: iso(d.updatedAt),
  };
}
export function toMovement(id: string, d: DocumentData): Movement {
  return {
    id, itemId: d.itemId, itemName: d.itemName, unit: d.unit, type: d.type, previousQuantity: d.previousQuantity,
    change: d.change, newQuantity: d.newQuantity, userId: d.userId, userName: d.userName, departmentId: d.departmentId,
    departmentName: d.departmentName, notes: d.notes, transactionDate: d.transactionDate, requestId: d.requestId ?? null,
    createdAt: iso(d.createdAt),
  };
}

/** Prices and suppliers are for the people who buy, so departments never receive them. */
const withCost = (actor: Actor, item: Item, d: DocumentData): Item =>
  isManagement(actor.role) ? { ...item, price: d.price ?? null, supplier: d.supplier ?? "" } : item;

export const canSee = (actor: Actor, departmentIds: string[]) =>
  isManagement(actor.role) || (actor.departmentId !== null && departmentIds.includes(actor.departmentId));

/** Whole numbers for countable units; up to 2 decimals for liters and kilograms. */
export function checkAmount(unit: string, n: number, field: string) {
  if (!allowsDecimals(unit) && !Number.isInteger(n)) throw invalid(field, m("Use a whole number for {unit}", { unit: { t: unit } }));
}

export async function listItems(actor: Actor): Promise<Item[]> {
  const q = isManagement(actor.role) ? col.items() : col.items().where("departmentIds", "array-contains", actor.departmentId);
  return (await q.get()).docs.map((d) => withCost(actor, toItem(d.id, d.data()), d.data())).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getItem(actor: Actor, id: string) {
  const doc = await col.items().doc(id).get();
  if (!doc.exists) throw notFound("Item");
  const item = toItem(id, doc.data()!);
  if (!canSee(actor, item.departmentIds)) throw forbidden("This item belongs to another department.");
  const open = await col.requests().where("itemId", "==", id).where("open", "==", true).get();
  return {
    item: withCost(actor, item, doc.data()!),
    openRequests: open.docs
      .filter((d) => canSee(actor, [d.get("departmentId")]))
      .map((d) => ({ id: d.id, code: d.get("code") as string, status: d.get("status") as string, departmentName: d.get("departmentName") as string })),
  };
}

async function checkReferences(data: { categoryId: string; departmentIds: string[] }) {
  const [categories, departments] = await Promise.all([listCategories(), listDepartments()]);
  if (!categories.some((c) => c.id === data.categoryId)) throw invalid("categoryId", "Choose a category");
  if (!data.departmentIds.every((d) => departments.some((x) => x.id === d))) throw invalid("departmentIds", "Choose a department");
  if (new Set(data.departmentIds).size !== data.departmentIds.length) throw invalid("departmentIds", "Choose each department once");
}
async function checkSku(tx: Transaction, sku: string, ownId: string | null) {
  const same = await tx.get(col.items().where("skuKey", "==", sku.toLowerCase()).limit(2));
  if (same.docs.some((d) => d.id !== ownId)) throw invalid("sku", "Another item already uses this SKU");
}

interface QuantityChange {
  movementId: string;
  type: MovementType;
  newQuantity: number;
  departmentId: string;
  departmentName: string;
  notes: string;
  transactionDate: string;
  requestId?: string;
}
/**
 * The only place that changes a stock quantity. Runs inside a transaction that has
 * already read the item, so two people acting at once can't overwrite each other.
 */
export function writeQuantity(
  tx: Transaction, actor: Actor, item: Item, c: QuantityChange, recipients: Awaited<ReturnType<typeof activeRecipients>>,
) {
  if (c.newQuantity < 0) throw new AppError(409, m("Only {a} in stock", { a: { q: item.quantity, u: item.unit } }));
  const at = now();
  affects(...item.departmentIds, c.departmentId);
  tx.update(col.items().doc(item.id), { quantity: c.newQuantity, updatedAt: at });
  // create() fails if this movement already exists, so a change can never be applied twice.
  tx.create(col.movements().doc(c.movementId), {
    itemId: item.id, itemName: item.name, unit: item.unit, type: c.type,
    previousQuantity: item.quantity, change: round2(c.newQuantity - item.quantity), newQuantity: c.newQuantity,
    userId: actor.id, userName: actor.name, departmentId: c.departmentId, departmentName: c.departmentName,
    notes: c.notes, transactionDate: c.transactionDate, requestId: c.requestId ?? null, createdAt: at,
    sortKey: `${iso(at)}_${c.movementId}`,
    departmentKey: `${c.departmentId}_${iso(at)}_${c.movementId}`,
    itemKey: `${item.id}_${iso(at)}_${c.movementId}`,
  });
  notifyIfLower(tx, recipients, item, item, { quantity: c.newQuantity, minStock: item.minStock });
}

/** PHY-0001, PHY-0002 and so on, one series per department. Items shared by several departments use SHR. */
async function nextSku(tx: Transaction, prefix: string) {
  const counterRef = col.system().doc("sku_counter");
  const counters = (await tx.get(counterRef)).data() ?? {};
  let n = (counters[prefix] as number | undefined) ?? 0;
  for (;;) {
    n++;
    const sku = `${prefix}-${String(n).padStart(4, "0")}`;
    // Someone may have typed this code by hand earlier, so skip any that is taken.
    if ((await tx.get(col.items().where("skuKey", "==", sku.toLowerCase()).limit(1))).empty) {
      return { sku, save: () => tx.set(counterRef, { ...counters, [prefix]: n }) };
    }
  }
}
const skuPrefix = (d: { code: string; name: string } | undefined) => (d?.code || d?.name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "ITM").toUpperCase();

export async function createItem(actor: Actor, input: z.infer<typeof newItemSchema>) {
  const { opId, quantity, ...rest } = input;
  checkAmount(rest.unit, quantity, "quantity");
  checkAmount(rest.unit, rest.minStock, "minStock");
  await checkReferences(rest);
  const ref = col.items().doc(opId);
  const first = (await listDepartments()).find((d) => d.id === rest.departmentIds[0]);
  const deptName = first?.name ?? "";
  await db().runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return;
    const automatic = rest.sku ? null : await nextSku(tx, rest.departmentIds.length > 1 ? "SHR" : skuPrefix(first));
    const data = { ...rest, sku: automatic?.sku ?? rest.sku };
    if (!automatic) await checkSku(tx, data.sku, null);
    const photos = data.photoId ? [{ id: data.photoId, kind: "product" as const }] : [];
    await checkPhotos(tx, actor, photos, ["product"]);
    const at = now();
    affects(...data.departmentIds);
    automatic?.save();
    tx.create(ref, { ...data, skuKey: data.sku.toLowerCase(), quantity, createdAt: at, updatedAt: at, createdBy: actor.id });
    attachPhotos(tx, photos, data.departmentIds);
    if (quantity > 0) {
      const movementId = `opening_${opId}`;
      tx.create(col.movements().doc(movementId), {
        itemId: opId, itemName: data.name, unit: data.unit, type: "STOCK_IN", previousQuantity: 0, change: quantity,
        newQuantity: quantity, userId: actor.id, userName: actor.name, departmentId: data.departmentIds[0],
        departmentName: deptName, notes: "Opening stock", transactionDate: iso(at).slice(0, 10), requestId: null, createdAt: at,
        sortKey: `${iso(at)}_${movementId}`,
        departmentKey: `${data.departmentIds[0]}_${iso(at)}_${movementId}`,
        itemKey: `${opId}_${iso(at)}_${movementId}`,
      });
    }
    addLog(tx, actor, "item.created", opId, m("Added {name} ({sku})", { name: data.name, sku: data.sku }));
  });
  return { id: opId };
}

export async function updateItem(actor: Actor, id: string, data: z.infer<typeof itemSchema>) {
  checkAmount(data.unit, data.minStock, "minStock");
  await checkReferences(data);
  const recipients = await activeRecipients();
  const ref = col.items().doc(id);
  const replaced = await transact(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw notFound("Item");
    const old = toItem(id, doc.data()!);
    checkAmount(data.unit, old.quantity, "unit");
    await checkSku(tx, data.sku, id);
    affects(...old.departmentIds, ...data.departmentIds);
    const changedPhoto = data.photoId !== old.photoId;
    const photos = changedPhoto && data.photoId ? [{ id: data.photoId, kind: "product" as const }] : [];
    await checkPhotos(tx, actor, photos, ["product"]);
    tx.update(ref, { ...data, skuKey: data.sku.toLowerCase(), updatedAt: now() });
    attachPhotos(tx, photos, data.departmentIds);
    if (!changedPhoto && old.photoId) tx.update(col.photos().doc(old.photoId), { departmentIds: data.departmentIds });
    notifyIfLower(tx, recipients, { ...data, id }, old, { quantity: old.quantity, minStock: data.minStock });
    addLog(tx, actor, "item.updated", id, data.minStock !== old.minStock
      ? m("Edited {name} ({sku}), minimum {from} to {to}", { name: data.name, sku: data.sku, from: old.minStock, to: data.minStock })
      : m("Edited {name} ({sku})", { name: data.name, sku: data.sku }));
    return changedPhoto ? old.photoId : null;
  });
  if (replaced) await deletePhoto(replaced).catch(console.error);
  return { id };
}

/** Changes one item's minimum on its own, so it can be set from a list without opening the whole form. */
export async function setMinimum(actor: Actor, id: string, minStock: number) {
  const recipients = await activeRecipients();
  await transact(async (tx) => {
    const ref = col.items().doc(id);
    const doc = await tx.get(ref);
    if (!doc.exists) throw notFound("Item");
    const old = toItem(id, doc.data()!);
    checkAmount(old.unit, minStock, "minStock");
    if (minStock === old.minStock) return;
    affects(...old.departmentIds);
    tx.update(ref, { minStock, updatedAt: now() });
    notifyIfLower(tx, recipients, old, old, { quantity: old.quantity, minStock });
    addLog(tx, actor, "item.minimum", id, m("{name}: minimum {from} to {a}", { name: old.name, from: old.minStock, a: { q: minStock, u: old.unit } }));
  });
}

export async function deleteItem(actor: Actor, id: string) {
  const ref = col.items().doc(id);
  const photoId = await db().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw notFound("Item");
    const open = await tx.get(col.requests().where("itemId", "==", id).where("open", "==", true).limit(1));
    if (!open.empty) throw new AppError(409, m("Finish restock request {code} first. It is still open for this item.", { code: open.docs[0].get("code") }));
    affects(...(doc.get("departmentIds") as string[]));
    tx.delete(ref);
    addLog(tx, actor, "item.deleted", id, m("Deleted {name} ({sku}) with {n} in stock", { name: doc.get("name"), sku: doc.get("sku"), n: doc.get("quantity") }));
    return doc.get("photoId") as string | null;
  });
  if (photoId) await deletePhoto(photoId).catch(console.error);
}

/** Which department a movement is recorded under. Staff always act for their own. */
export function actingDepartment(actor: Actor, item: Item, chosen: string | undefined): string {
  if (isStaff(actor.role)) return actor.departmentId!;
  if (chosen) {
    if (!item.departmentIds.includes(chosen)) throw invalid("departmentId", "This item isn't assigned to that department");
    return chosen;
  }
  if (item.departmentIds.length === 1) return item.departmentIds[0];
  throw invalid("departmentId", "Choose a department");
}

const LOG_ACTION = { STOCK_IN: "stock.added", STOCK_OUT: "stock.deducted", ADJUSTMENT: "stock.adjusted" } as const;

export async function recordMovement(actor: Actor, input: z.infer<typeof movementSchema>) {
  if (actor.role === "manager") throw forbidden("Managers can view stock but not change it.");
  if (input.type !== "STOCK_OUT" && actor.role !== "admin") {
    throw forbidden("Only an Admin can add or adjust stock directly. Request a restock instead.");
  }
  const [recipients, departments] = await Promise.all([activeRecipients(), listDepartments()]);
  return transact(async (tx) => {
    const movementRef = col.movements().doc(input.opId);
    const [done, doc] = await Promise.all([tx.get(movementRef), tx.get(col.items().doc(input.itemId))]);
    if (done.exists) {
      if (done.get("userId") !== actor.id) throw forbidden();
      return { newQuantity: done.get("newQuantity") as number };
    }
    if (!doc.exists) throw notFound("Item");
    const item = toItem(doc.id, doc.data()!);
    if (!canSee(actor, item.departmentIds)) throw forbidden("This item belongs to another department.");
    const departmentId = actingDepartment(actor, item, input.departmentId);
    const entered = input.type === "ADJUSTMENT" ? input.newQuantity : input.quantity;
    checkAmount(item.unit, entered, input.type === "ADJUSTMENT" ? "newQuantity" : "quantity");
    if (input.type === "STOCK_OUT" && entered > item.quantity) {
      throw invalid("quantity", item.quantity === 0 ? "This item is out of stock" : m("Only {a} in stock", { a: { q: item.quantity, u: item.unit } }));
    }
    if (input.type === "ADJUSTMENT" && entered === item.quantity) throw invalid("newQuantity", "This is already the current quantity");
    const newQuantity =
      input.type === "ADJUSTMENT" ? entered : round2(item.quantity + (input.type === "STOCK_IN" ? entered : -entered));
    writeQuantity(tx, actor, item, {
      movementId: input.opId, type: input.type, newQuantity, departmentId,
      departmentName: departments.find((d) => d.id === departmentId)?.name ?? "",
      notes: input.notes, transactionDate: input.type === "STOCK_IN" ? input.transactionDate : iso(now()).slice(0, 10),
    }, recipients);
    addLog(tx, actor, LOG_ACTION[input.type], item.id, m("{name}: {from} to {a}", { name: item.name, from: item.quantity, a: { q: newQuantity, u: item.unit } }));
    return { newQuantity };
  });
}

export async function listMovements(actor: Actor, q: { cursor: string | null; itemId?: string; type?: string; departmentId?: string; search?: string }) {
  const filter = (x: Movement) =>
    (!q.type || x.type === q.type) && (!q.search || `${x.itemName} ${x.userName}`.toLowerCase().includes(q.search.toLowerCase()));
  const common = { collection: col.movements(), cursor: q.cursor, map: toMovement, filter };
  if (q.itemId) {
    const doc = await col.items().doc(q.itemId).get();
    if (!doc.exists) throw notFound("Item");
    if (!canSee(actor, doc.get("departmentIds"))) throw forbidden();
    return pageQuery({ ...common, key: "itemKey", prefix: `${q.itemId}_`, size: 15 });
  }
  const departmentId = isStaff(actor.role) ? actor.departmentId! : q.departmentId;
  return departmentId
    ? pageQuery({ ...common, key: "departmentKey", prefix: `${departmentId}_` })
    : pageQuery({ ...common, key: "sortKey" });
}

/** Lets Admin or Manager nudge the department that owns a low item to send a request. */
export async function remindDepartment(actor: Actor, itemId: string) {
  const { item, openRequests } = await getItem(actor, itemId);
  if (item.status === "IN_STOCK") throw new AppError(409, "This item is back above its minimum.");
  if (openRequests.length) throw new AppError(409, m("Request {code} is already open for this item.", { code: openRequests[0].code }));
  const to = inDepartments(await activeRecipients(), item.departmentIds);
  if (!to.length) throw new AppError(409, "No active staff are assigned to this item's department yet.");
  affects(...item.departmentIds);
  await commit((batch) => {
    notify(batch, to, {
    title: m("Please request a restock of {item}", { item: item.name }),
    body: m("{name} noticed there is {a} left.", { name: actor.name, a: { q: item.quantity, u: item.unit } }),
    link: `/requests/new?item=${item.id}`, kind: item.status === "OUT_OF_STOCK" ? "out" : "low",
  });
  addLog(batch, actor, "stock.reminder", item.id, m("Asked the department to restock {item}", { item: item.name }));
  });
  return { reminded: to.length };
}
