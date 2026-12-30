import "server-only";
import type { z } from "zod";
import type { editUserSchema, newUserSchema } from "@/lib/schemas";
import { m } from "@/lib/i18n";
import { isStaff, ROLE_LABEL, type Role, type UserRow } from "@/lib/types";
import type { Actor } from "./auth";
import { DEFAULT_SETTINGS, listDepartments } from "./departments";
import { AppError, invalid, notFound } from "./errors";
import { auth, col, db, iso, now } from "./firebase";
import { addLog } from "./logs";
import { forgetDevices } from "./push";

export async function listUsers(): Promise<UserRow[]> {
  const snap = await col.users().get();
  return snap.docs.map((d) => ({
    id: d.id, name: d.get("name"), email: d.get("email"), role: d.get("role"), departmentId: d.get("departmentId") ?? null,
    active: d.get("active"), createdAt: iso(d.get("createdAt")), lastLoginAt: iso(d.get("lastLoginAt")) || null,
  })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Physiotherapists can only join a physiotherapy-staffed department, cleaners only a cleaning one. */
async function resolveDepartment(role: Role, departmentId: string | null) {
  if (!isStaff(role)) return null;
  const d = (await listDepartments()).find((x) => x.id === departmentId);
  if (!d) throw invalid("departmentId", "Choose a department for this user");
  if (d.staffRole !== role) throw invalid("departmentId", m("{dept} is not staffed by the {role} role", { dept: { t: d.name }, role: { t: ROLE_LABEL[role] } }));
  return d.id;
}

const code = (e: unknown) => (e as { code?: string })?.code ?? "";
function explainAuthError(e: unknown): never {
  if (code(e) === "auth/email-already-exists") throw invalid("email", "An account with this email already exists");
  if (code(e) === "auth/invalid-password") throw invalid("password", "Use a stronger password");
  throw e;
}

export async function createUser(actor: Actor, input: z.infer<typeof newUserSchema>) {
  const departmentId = await resolveDepartment(input.role, input.departmentId);
  const email = input.email.toLowerCase();
  const user = await auth().createUser({ email, password: input.password, displayName: input.name }).catch(explainAuthError);
  try {
    await auth().setCustomUserClaims(user.uid, { role: input.role, departmentId });
    const batch = db().batch();
    batch.create(col.users().doc(user.uid), {
      name: input.name, email, role: input.role, departmentId, active: true, createdAt: now(), lastLoginAt: null,
    });
    addLog(batch, actor, "user.created", user.uid, m("Created {name} as {role}", { name: input.name, role: { t: ROLE_LABEL[input.role] } }));
    await batch.commit();
  } catch (e) {
    await auth().deleteUser(user.uid).catch(() => {});
    throw e;
  }
  return { id: user.uid };
}

export async function updateUser(actor: Actor, id: string, input: z.infer<typeof editUserSchema>) {
  const ref = col.users().doc(id);
  const old = (await ref.get()).data();
  if (!old) throw notFound("User");
  if (id === actor.id && (input.role !== "admin" || !input.active)) {
    throw new AppError(409, "You can't remove your own Admin access. Ask another Admin to do it.");
  }
  const departmentId = await resolveDepartment(input.role, input.departmentId);
  const changes: Record<string, unknown> = { name: input.name, role: input.role, departmentId, active: input.active };
  if (input.password || !input.active) changes.sessionsValidAfter = now();

  // The users document is what every request is checked against, so it changes first.
  const batch = db().batch();
  batch.update(ref, changes);
  const parts = [
    old.role !== input.role && m("Changed {name} from {from} to {to}", { name: input.name, from: { t: ROLE_LABEL[old.role as Role] }, to: { t: ROLE_LABEL[input.role] } }),
    old.active !== input.active && m(input.active ? "Reactivated {name}" : "Deactivated {name}", { name: input.name }),
    old.departmentId !== departmentId && m("Moved {name} to another department", { name: input.name }),
    input.password && m("Reset the password of {name}", { name: input.name }),
  ].filter((x) => typeof x === "string");
  for (const text of parts.length ? parts : [m("Updated {name}", { name: input.name })]) addLog(batch, actor, "user.updated", id, text);
  await batch.commit();
  await auth().updateUser(id, {
    displayName: input.name, disabled: !input.active, ...(input.password ? { password: input.password } : {}),
  }).catch(explainAuthError);
  await auth().setCustomUserClaims(id, { role: input.role, departmentId });
  if (input.password || !input.active) await Promise.all([auth().revokeRefreshTokens(id), forgetDevices(id)]);
}

export async function renameSelf(actor: Actor, name: string) {
  const batch = db().batch();
  batch.update(col.users().doc(actor.id), { name });
  addLog(batch, { ...actor, name }, "user.updated", actor.id, "Updated own profile");
  await batch.commit();
}

const STARTER_CATEGORIES = ["Treatment supplies", "Exercise equipment", "Cleaning products", "Consumables"];

/** The Firebase account that becomes the first Admin. A UID identifies an account but can't be used to sign in, so it isn't secret. */
const FIRST_ADMIN_UID = process.env.ADMIN_UID?.trim() || "dDtR50iHDqRVmtBImFUMegtajoJ3";

/**
 * First sign-in only: makes FIRST_ADMIN_UID the Admin and creates the two departments.
 * Anyone can register an account with the public API key, so "whoever signs in first"
 * would not be safe. Once done, the setting has no effect.
 */
export async function claimFirstAdmin(uid: string, email: string, displayName: string, timezone: string): Promise<boolean> {
  if (uid !== FIRST_ADMIN_UID) return false;
  const lock = col.system().doc("setup");
  const name = displayName.trim() || "Admin";
  const claimed = await db().runTransaction(async (tx) => {
    if ((await tx.get(lock)).exists) return false;
    const at = now();
    tx.create(lock, { at, by: uid });
    tx.create(col.users().doc(uid), { name, email: email.toLowerCase(), role: "admin", departmentId: null, active: true, createdAt: at, lastLoginAt: null });
    tx.set(col.departments().doc("physiotherapy"), { name: "Physiotherapy", code: "PHY", staffRole: "physiotherapist", description: "", updatedAt: at });
    tx.set(col.departments().doc("cleaning"), { name: "Cleaning Service", code: "CLN", staffRole: "cleaning", description: "", updatedAt: at });
    for (const c of STARTER_CATEGORIES) tx.set(col.categories().doc(), { name: c, updatedAt: at });
    tx.set(col.system().doc("settings"), { ...DEFAULT_SETTINGS, timezone });
    addLog(tx, { id: uid, name, role: "admin", departmentId: null, departmentName: "" }, "system.setup", null, "Set up the clinic");
    return true;
  });
  if (claimed) await auth().setCustomUserClaims(uid, { role: "admin", departmentId: null });
  return claimed;
}
