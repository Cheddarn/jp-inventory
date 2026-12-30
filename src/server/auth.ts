import "server-only";
import { cache } from "react";
import { isStaff, type Me } from "@/lib/types";
import { auth, col, now, Timestamp } from "./firebase";
import { AppError } from "./errors";
import { addLog } from "./logs";
import { openSession, readSession } from "./session";
import { departmentName } from "./departments";
import { claimFirstAdmin } from "./users";

export interface Actor extends Me { departmentName: string }

/**
 * Resolves the session cookie to a user. The role comes from the users document
 * on every request, not from the cookie, so a role change or deactivation takes
 * effect on the very next click.
 */
export const currentActor = cache(async (): Promise<Actor | null> => {
  const session = await readSession();
  if (!session) return null;
  const { uid, signedInAt } = session;
  const doc = await col.users().doc(uid).get();
  const u = doc.data();
  if (!u || !u.active) return null;
  if (u.sessionsValidAfter && signedInAt < u.sessionsValidAfter.toMillis()) return null;
  return {
    id: uid, name: u.name, email: u.email, role: u.role,
    departmentId: isStaff(u.role) ? u.departmentId : null,
    departmentName: isStaff(u.role) ? await departmentName(u.departmentId) : "",
  };
});

export async function requireActor(): Promise<Actor> {
  const actor = await currentActor();
  if (!actor) throw new AppError(401, "Your session has ended. Sign in again.");
  return actor;
}

export async function startSession(idToken: string, timezone: string) {
  let decoded;
  try { decoded = await auth().verifyIdToken(idToken); } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(401, "Sign-in could not be verified. Try again.");
  }
  if (Date.now() / 1000 - decoded.auth_time > 300) throw new AppError(401, "Sign in again to continue.");
  const ref = col.users().doc(decoded.uid);
  let u = (await ref.get()).data();
  if (!u && (await claimFirstAdmin(decoded.uid, decoded.email ?? "", decoded.name ?? "", timezone))) u = (await ref.get()).data();
  if (!u) throw new AppError(403, "This account hasn't been set up for the clinic. Ask an Admin to add you.");
  if (!u.active) throw new AppError(403, "This account is deactivated. Ask an Admin to turn it back on.");
  // A password change or reset ends every older session. Firebase records when that happened.
  const changedAt = Timestamp.fromDate(new Date((await auth().getUser(decoded.uid)).tokensValidAfterTime ?? 0));
  const validAfter = u.sessionsValidAfter && u.sessionsValidAfter.toMillis() > changedAt.toMillis() ? u.sessionsValidAfter : changedAt;
  const batch = ref.firestore.batch();
  batch.update(ref, { lastLoginAt: now(), sessionsValidAfter: validAfter });
  addLog(batch, {
    id: decoded.uid, name: u.name, role: u.role, departmentId: u.departmentId ?? null,
    departmentName: await departmentName(u.departmentId),
  }, "user.login", null, "Signed in");
  await batch.commit();
  await openSession(decoded.uid);
}
