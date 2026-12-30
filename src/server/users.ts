import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { z } from "zod";
import type { editUserSchema, newUserSchema, setupSchema } from "@/lib/schemas";
import { isStaff, ROLE_LABEL, type Role, type UserRow } from "@/lib/types";
import type { Actor } from "./auth";
import { listDepartments } from "./departments";
import { AppError, invalid, notFound } from "./errors";
import { auth, col, db, iso, now } from "./firebase";
import { addLog } from "./logs";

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
  if (d.staffRole !== role) throw invalid("departmentId", `${d.name} is not staffed by the ${ROLE_LABEL[role]} role`);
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
    addLog(batch, actor, "user.created", user.uid, `Created ${input.name} as ${ROLE_LABEL[input.role]}`);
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
    old.role !== input.role && `role ${ROLE_LABEL[old.role as Role]} to ${ROLE_LABEL[input.role]}`,
    old.active !== input.active && (input.active ? "reactivated" : "deactivated"),
    old.departmentId !== departmentId && "department changed",
    input.password && "password reset",
  ].filter(Boolean);
  addLog(batch, actor, "user.updated", id, `Updated ${input.name}${parts.length ? `: ${parts.join(", ")}` : ""}`);
  await batch.commit();
  await auth().updateUser(id, {
    displayName: input.name, disabled: !input.active, ...(input.password ? { password: input.password } : {}),
  }).catch(explainAuthError);
  await auth().setCustomUserClaims(id, { role: input.role, departmentId });
  if (input.password || !input.active) await auth().revokeRefreshTokens(id);
}

export async function renameSelf(actor: Actor, name: string) {
  const batch = db().batch();
  batch.update(col.users().doc(actor.id), { name });
  addLog(batch, { ...actor, name }, "user.updated", actor.id, "Updated own profile");
  await batch.commit();
}

export const isSetUp = async () => (await col.system().doc("setup").get()).exists;

const digest = (s: string) => createHash("sha256").update(s).digest();
const STARTER_CATEGORIES = ["Treatment supplies", "Exercise equipment", "Cleaning products", "Consumables"];

/** Creates the first Admin and the two departments. Works once, and only with SETUP_KEY. */
export async function runSetup(input: z.infer<typeof setupSchema>) {
  const expected = process.env.SETUP_KEY ?? "";
  if (expected.length < 12) throw new AppError(503, "Add a SETUP_KEY of at least 12 characters to the environment variables, then redeploy.");
  if (!timingSafeEqual(digest(input.setupKey), digest(expected))) throw invalid("setupKey", "That setup key is not correct");
  const lock = col.system().doc("setup");
  try { await lock.create({ at: now() }); } catch (e) {
    if ((e as { code?: number }).code === 6) throw new AppError(409, "The clinic is already set up. Sign in instead.");
    throw e;
  }
  let uid: string | null = null;
  try {
    const email = input.email.toLowerCase();
    uid = (await auth().createUser({ email, password: input.password, displayName: input.name }).catch(explainAuthError)).uid;
    await auth().setCustomUserClaims(uid, { role: "admin", departmentId: null });
    const at = now();
    const batch = db().batch();
    batch.create(col.users().doc(uid), { name: input.name, email, role: "admin", departmentId: null, active: true, createdAt: at, lastLoginAt: null });
    batch.set(col.departments().doc("physiotherapy"), { name: "Physiotherapy", staffRole: "physiotherapist", description: "", updatedAt: at });
    batch.set(col.departments().doc("cleaning"), { name: "Cleaning Service", staffRole: "cleaning", description: "", updatedAt: at });
    for (const name of STARTER_CATEGORIES) batch.set(col.categories().doc(), { name, updatedAt: at });
    batch.set(col.system().doc("settings"), { clinicName: input.clinicName, defaultMinStock: 5, timezone: input.timezone });
    addLog(batch, { id: uid, name: input.name, role: "admin", departmentId: null, departmentName: "" }, "system.setup", null, "Set up the clinic");
    await batch.commit();
  } catch (e) {
    if (uid) await auth().deleteUser(uid).catch(() => {});
    await lock.delete().catch(() => {});
    throw e;
  }
}
