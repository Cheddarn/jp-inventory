import "server-only";
import type { z } from "zod";
import type { departmentSchema, categorySchema } from "@/lib/schemas";
import { m } from "@/lib/i18n";
import { isStaff, type Category, type Department, type Meta, type Settings } from "@/lib/types";
import type { Actor } from "./auth";
import { AppError, invalid, notFound } from "./errors";
import { col, db, now } from "./firebase";
import { addLog } from "./logs";

export async function listDepartments(): Promise<Department[]> {
  const snap = await col.departments().get();
  return snap.docs
    .map((d) => ({ id: d.id, name: d.get("name"), staffRole: d.get("staffRole"), description: d.get("description") ?? "",
      code: d.get("code") ?? "", head: d.get("head") ?? "", phone: d.get("phone") ?? "", location: d.get("location") ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
export async function departmentName(id: string | null | undefined): Promise<string> {
  return id ? ((await col.departments().doc(id).get()).get("name") ?? "") : "";
}
export async function listCategories(): Promise<Category[]> {
  const snap = await col.categories().get();
  return snap.docs.map((d) => ({ id: d.id, name: d.get("name") })).sort((a, b) => a.name.localeCompare(b.name));
}

export const DEFAULT_SETTINGS: Settings = { clinicName: "Jade Physio", timezone: "Asia/Jakarta" };
export async function getSettings(): Promise<Settings> {
  const d = (await col.system().doc("settings").get()).data();
  return {
    clinicName: d?.clinicName ?? DEFAULT_SETTINGS.clinicName,
    timezone: d?.timezone ?? DEFAULT_SETTINGS.timezone,
  };
}
export async function saveSettings(actor: Actor, data: Settings) {
  const batch = db().batch();
  batch.set(col.system().doc("settings"), data);
  addLog(batch, actor, "settings.updated", null, "Updated system settings");
  await batch.commit();
}

export async function getMeta(actor: Actor): Promise<Meta> {
  const [departments, categories, settings] = await Promise.all([listDepartments(), listCategories(), getSettings()]);
  const { id, name, email, role, departmentId } = actor;
  return {
    me: { id, name, email, role, departmentId }, categories, settings,
    departments: isStaff(role) ? departments.filter((d) => d.id === departmentId) : departments,
  };
}

export async function saveDepartment(actor: Actor, id: string | null, data: z.infer<typeof departmentSchema>) {
  const all = await listDepartments();
  if (all.some((d) => d.id !== id && d.name.toLowerCase() === data.name.toLowerCase())) {
    throw invalid("name", "A department with this name already exists");
  }
  if (all.some((d) => d.id !== id && d.code === data.code)) throw invalid("code", "Another department already uses this code");
  const existing = id ? all.find((d) => d.id === id) : null;
  if (id && !existing) throw notFound("Department");
  if (existing && existing.staffRole !== data.staffRole) {
    const assigned = await col.users().where("departmentId", "==", id).limit(1).get();
    if (!assigned.empty) throw invalid("staffRole", "Move this department's users first, then change its staff role");
  }
  const ref = id ? col.departments().doc(id) : col.departments().doc();
  const batch = db().batch();
  batch.set(ref, { ...data, updatedAt: now() }, { merge: true });
  addLog(batch, actor, id ? "department.updated" : "department.created", ref.id, m(id ? "Updated department {name}" : "Created department {name}", { name: { t: data.name } }));
  await batch.commit();
  return { id: ref.id };
}

export async function deleteDepartment(actor: Actor, id: string) {
  await db().runTransaction(async (tx) => {
    const ref = col.departments().doc(id);
    const doc = await tx.get(ref);
    if (!doc.exists) throw notFound("Department");
    const [items, users, requests] = await Promise.all([
      tx.get(col.items().where("departmentIds", "array-contains", id).limit(1)),
      tx.get(col.users().where("departmentId", "==", id).limit(1)),
      tx.get(col.requests().where("openDepartment", "==", id).limit(1)),
    ]);
    if (!items.empty) throw new AppError(409, "This department still has inventory items. Move or delete them first.");
    if (!users.empty) throw new AppError(409, "This department still has users. Move them first.");
    if (!requests.empty) throw new AppError(409, "This department still has open restock requests.");
    tx.delete(ref);
    addLog(tx, actor, "department.deleted", id, m("Deleted department {name}", { name: { t: doc.get("name") } }));
  });
}

export async function saveCategory(actor: Actor, id: string | null, data: z.infer<typeof categorySchema>) {
  const all = await listCategories();
  if (id && !all.some((c) => c.id === id)) throw notFound("Category");
  if (all.some((c) => c.id !== id && c.name.toLowerCase() === data.name.toLowerCase())) {
    throw invalid("name", "A category with this name already exists");
  }
  const ref = id ? col.categories().doc(id) : col.categories().doc();
  const batch = db().batch();
  batch.set(ref, { ...data, updatedAt: now() }, { merge: true });
  addLog(batch, actor, id ? "category.updated" : "category.created", ref.id, m(id ? "Renamed category to {name}" : "Created category {name}", { name: { t: data.name } }));
  await batch.commit();
  return { id: ref.id };
}
export async function deleteCategory(actor: Actor, id: string) {
  await db().runTransaction(async (tx) => {
    const ref = col.categories().doc(id);
    const doc = await tx.get(ref);
    if (!doc.exists) throw notFound("Category");
    const used = await tx.get(col.items().where("categoryId", "==", id).limit(1));
    if (!used.empty) throw new AppError(409, "Items still use this category. Move them to another one first.");
    tx.delete(ref);
    addLog(tx, actor, "category.deleted", id, m("Deleted category {name}", { name: { t: doc.get("name") } }));
  });
}
