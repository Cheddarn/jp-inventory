import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import * as webpush from "web-push";
import type { Transaction, WriteBatch } from "firebase-admin/firestore";
import type { z } from "zod";
import { toLang, translate, type Lang } from "@/lib/i18n";
import type { pushSchema } from "@/lib/schemas";
import type { Actor } from "./auth";
import { AppError } from "./errors";
import { col, db, now } from "./firebase";
import { outboxes, type Message } from "./outbox";

/**
 * Web Push: the message goes from this server to the browser maker's delivery service, then to
 * the phone, encrypted so only that phone can read it. The signing keys are made on first use
 * and kept in Firestore, which only the server can read, so there is nothing to configure.
 */
async function keys(): Promise<{ publicKey: string; privateKey: string }> {
  const ref = col.system().doc("push");
  const saved = (await ref.get()).data();
  if (saved) return saved as { publicKey: string; privateKey: string };
  return db().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (doc.exists) return doc.data() as { publicKey: string; privateKey: string };
    const made = webpush.generateVAPIDKeys();
    tx.create(ref, made);
    return made;
  });
}
export const publicKey = async () => (await keys()).publicKey;

/** The delivery services of Chrome, Edge, Firefox and Safari. Anything else could make this server call an address of an attacker's choosing. */
const SERVICES = /^(fcm\.googleapis\.com|jmt17\.google\.com|(.+\.)?push\.services\.mozilla\.com|(.+\.)?push\.apple\.com|(.+\.)?notify\.windows\.com)$/;
function assertDeliveryService(endpoint: string) {
  const url = new URL(endpoint);
  const test = process.env.PUSH_TEST_ORIGIN;
  if (test && process.env.FIRESTORE_EMULATOR_HOST && url.origin === test) return;
  if (url.protocol !== "https:" || url.port || !SERVICES.test(url.hostname)) throw new AppError(422, "This browser's notification service isn't supported.");
}

const idFor = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

/** One record per device. If someone else signs in on the same phone, the device moves to them. */
export async function subscribe(actor: Actor, s: z.infer<typeof pushSchema>, lang: Lang) {
  assertDeliveryService(s.endpoint);
  await col.push().doc(idFor(s.endpoint)).set({ userId: actor.id, endpoint: s.endpoint, lang, p256dh: s.keys.p256dh, auth: s.keys.auth, createdAt: now() });
}
export async function unsubscribe(actor: Actor, endpoint: string) {
  const ref = col.push().doc(idFor(endpoint));
  const doc = await ref.get();
  if (doc.exists && doc.get("userId") === actor.id) await ref.delete();
}
export async function forgetDevices(userId: string) {
  const snap = await col.push().where("userId", "==", userId).get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
}

const origin = () => (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://jp-inventory.vercel.app");

/** Returns how many devices accepted the message. A failed device never affects the others. */
export async function send(messages: Message[]): Promise<number> {
  if (!messages.length) return 0;
  const vapid = await keys();
  const users = [...new Set(messages.map((m) => m.userId))];
  const devices = (await Promise.all(users.map((u) => col.push().where("userId", "==", u).get()))).flatMap((s) => s.docs);
  let delivered = 0;
  await Promise.all(devices.flatMap((d) => messages.filter((m) => m.userId === d.get("userId")).map(async (m) => {
    try {
      assertDeliveryService(d.get("endpoint"));
      const r = webpush.generateRequestDetails(
        { endpoint: d.get("endpoint"), keys: { p256dh: d.get("p256dh"), auth: d.get("auth") } },
        JSON.stringify({ title: translate(toLang(d.get("lang")), m.title), body: translate(toLang(d.get("lang")), m.body), link: m.link, tag: m.link }),
        { TTL: 24 * 60 * 60, urgency: "high", vapidDetails: { subject: origin(), ...vapid } },
      );
      const res = await fetch(r.endpoint, {
        method: "POST", headers: r.headers as unknown as Record<string, string>, body: new Uint8Array(r.body), redirect: "error", signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) delivered++;
      else if (res.status === 404 || res.status === 410) await d.ref.delete(); // the person turned notifications off or removed the app
      else console.error("push refused", res.status, new URL(d.get("endpoint")).hostname);
    } catch (e) { console.error("push failed", e); }
  })));
  return delivered;
}

const deliverLater = (messages: Message[]) => {
  // Runs after the person has their answer, so a slow phone network never slows the app down.
  if (messages.length) after(() => send(messages).catch(console.error));
};

/** A transaction whose notifications are pushed once, and only after it has been saved. */
export async function transact<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  let outbox: Message[] = [];
  const result = await db().runTransaction((tx) => {
    outbox = []; // Firestore may run this more than once when people collide
    outboxes.set(tx, outbox);
    return fn(tx);
  });
  deliverLater(outbox);
  return result;
}
export async function commit(fn: (batch: WriteBatch) => void) {
  const batch = db().batch();
  const outbox: Message[] = [];
  outboxes.set(batch, outbox);
  fn(batch);
  await batch.commit();
  deliverLater(outbox);
}
