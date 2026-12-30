import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { isStaff, type Me } from "@/lib/types";
import { auth, col, iso, now } from "./firebase";
import { AppError } from "./errors";
import { addLog } from "./logs";
import { departmentName } from "./departments";
import { claimFirstAdmin } from "./users";

export const SESSION_COOKIE = "session";
const SESSION_MS = 5 * 24 * 60 * 60 * 1000;

export interface Actor extends Me { departmentName: string }

/**
 * Resolves the session cookie to a user. The role comes from the users document
 * on every request, not from the cookie, so a role change or deactivation takes
 * effect on the very next click.
 */
export const currentActor = cache(async (): Promise<Actor | null> => {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  let uid: string, signedInAt: number;
  try {
    const decoded = await auth().verifySessionCookie(cookie);
    uid = decoded.uid;
    signedInAt = decoded.auth_time * 1000;
  } catch (e) {
    if (e instanceof AppError) throw e;
    return null;
  }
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
  const cookie = await auth().createSessionCookie(idToken, { expiresIn: SESSION_MS });
  const at = now();
  const batch = ref.firestore.batch();
  batch.update(ref, { lastLoginAt: at });
  addLog(batch, {
    id: decoded.uid, name: u.name, role: u.role, departmentId: u.departmentId ?? null,
    departmentName: await departmentName(u.departmentId),
  }, "user.login", null, "Signed in");
  await batch.commit();
  (await cookies()).set(SESSION_COOKIE, cookie, {
    httpOnly: true, secure: process.env.NODE_ENV === "production" && !process.env.FIRESTORE_EMULATOR_HOST,
    sameSite: "lax", path: "/", maxAge: SESSION_MS / 1000,
  });
  return { ok: true, at: iso(at) };
}
