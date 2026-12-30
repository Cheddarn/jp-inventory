import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { getSecurityRules } from "firebase-admin/security-rules";
import { FieldValue } from "firebase-admin/firestore";
import { after } from "next/server";
import { isManagement } from "@/lib/types";
import type { Actor } from "./auth";
import { listDepartments } from "./departments";
import { AppError } from "./errors";
import { app, auth, col, db } from "./firebase";
import { FIRESTORE_RULES } from "./rules";

const MANAGEMENT = "management";
const changed = new AsyncLocalStorage<Set<string>>();

/** Notes whose screens the current request makes out of date. "everyone" is for shared settings, users and master data. */
export const affects = (...departments: (string | "everyone")[]) => departments.forEach((d) => changed.getStore()?.add(d));

/** Runs a write, then tells the affected screens to reload. Nothing is sent if the write failed. */
export async function announcing<T>(work: () => Promise<T>): Promise<T> {
  const departments = new Set<string>();
  const result = await changed.run(departments, work);
  if (departments.size) after(() => publish(departments).catch((e) => console.error("signal failed", e)));
  return result;
}

async function publish(departments: Set<string>) {
  const scopes = new Set([MANAGEMENT, ...(departments.has("everyone") ? (await listDepartments()).map((d) => d.id) : departments)]);
  const batch = db().batch();
  for (const scope of scopes) batch.set(col.signals().doc(scope), { count: FieldValue.increment(1) }, { merge: true });
  await batch.commit();
}

/** A short-lived Firebase sign-in that can do one thing: listen to this person's signal. */
export async function realtimeToken(actor: Actor) {
  const scope = isManagement(actor.role) ? MANAGEMENT : actor.departmentId!;
  return { scope, token: await auth().createCustomToken(actor.id, { scope }) };
}

const emulated = () => Boolean(process.env.FIRESTORE_EMULATOR_HOST);
export async function realtimeEnabled(): Promise<boolean> {
  if (emulated()) return true;
  const rules = await getSecurityRules(app()).getFirestoreRuleset().catch(() => null);
  return rules?.source.some((f) => f.content.trim() === FIRESTORE_RULES.trim()) ?? false;
}
/** Publishes firestore.rules to the clinic's Firebase project. Only ever run when an Admin asks for it. */
export async function enableRealtime() {
  if (emulated()) return;
  try {
    await getSecurityRules(app()).releaseFirestoreRulesetFromSource(FIRESTORE_RULES);
  } catch (e) {
    console.error(e);
    throw new AppError(502, "Firebase didn't accept the change from here. Copy the rules below into Firebase instead.");
  }
}
export const rulesText = () => FIRESTORE_RULES;
