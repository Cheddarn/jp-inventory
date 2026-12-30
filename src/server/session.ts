import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { col, db } from "./firebase";

const NAME = "session";
const YEAR = 365 * 24 * 60 * 60;
const RENEW_AFTER = 7 * 24 * 60 * 60 * 1000;

interface Session { uid: string; signedInAt: number; renewedAt: number }

/** Signing key: made on first use, kept where only the server can read it, remembered while this server runs. */
let key: Promise<Buffer> | undefined;
function signingKey() {
  key ??= db().runTransaction(async (tx) => {
    const ref = col.system().doc("session");
    const doc = await tx.get(ref);
    if (doc.exists) return Buffer.from(doc.get("key"), "base64");
    const made = randomBytes(32);
    tx.create(ref, { key: made.toString("base64") });
    return made;
  }).catch((e) => { key = undefined; throw e; });
  return key;
}
const sign = async (payload: string) => createHmac("sha256", await signingKey()).update(payload).digest();

async function write(s: Session) {
  const payload = Buffer.from(JSON.stringify([s.uid, s.signedInAt, s.renewedAt])).toString("base64url");
  (await cookies()).set(NAME, `${payload}.${(await sign(payload)).toString("base64url")}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production" && !process.env.FIRESTORE_EMULATOR_HOST,
    sameSite: "lax", path: "/", maxAge: YEAR,
  });
}

/** Who the cookie says this is. Callers must still check the user is active and `signedInAt` is recent enough. */
export async function readSession(): Promise<Session | null> {
  const [payload, mac, extra] = (await cookies()).get(NAME)?.value.split(".") ?? [];
  if (!payload || !mac || extra !== undefined) return null;
  const given = Buffer.from(mac, "base64url");
  const expected = await sign(payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const [uid, signedInAt, renewedAt] = JSON.parse(Buffer.from(payload, "base64url").toString());
  return Date.now() - renewedAt > YEAR * 1000 ? null : { uid, signedInAt, renewedAt };
}
export const openSession = (uid: string) => write({ uid, signedInAt: Date.now(), renewedAt: Date.now() });
/** Anyone who opens the app at least once a year never has to sign in again. */
export async function renewSession() {
  const s = await readSession();
  if (s && Date.now() - s.renewedAt > RENEW_AFTER) await write({ ...s, renewedAt: Date.now() });
}
export const closeSession = async () => { (await cookies()).delete(NAME); };
