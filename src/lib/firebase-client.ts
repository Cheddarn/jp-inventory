"use client";
import { t } from "@/lib/i18n";
import { getApps, initializeApp } from "firebase/app";
import {
  connectAuthEmulator, EmailAuthProvider, inMemoryPersistence, initializeAuth, reauthenticateWithCredential,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updatePassword, type Auth,
} from "firebase/auth";
import { api } from "./client";

let instance: Auth | undefined;
/** Used only to prove who someone is. The lasting session is an HTTP-only cookie the browser's scripts can't read. */
function auth() {
  if (instance) return instance;
  const app = getApps()[0] ?? initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  });
  instance = initializeAuth(app, { persistence: inMemoryPersistence });
  const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR;
  if (emulator) connectAuthEmulator(instance, emulator, { disableWarnings: true });
  return instance;
}

function explain(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? "";
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return new Error(t("Email or password is incorrect."));
  if (code.includes("user-disabled")) return new Error(t("This account is deactivated. Ask an Admin to turn it back on."));
  if (code.includes("too-many-requests")) return new Error(t("Too many attempts. Wait a few minutes, then try again."));
  if (code.includes("network")) return new Error(t("No connection. Check your internet, then try again."));
  if (code.includes("weak-password")) return new Error(t("Choose a stronger password."));
  if (/api-key|configuration-not-found|operation-not-allowed/.test(code)) return new Error(t("Sign-in isn't set up yet. Turn on Email/Password in Firebase Authentication and check the API key."));
  return e instanceof Error ? e : new Error(t("Sign-in failed. Try again."));
}

export async function signIn(email: string, password: string) {
  let idToken: string;
  try {
    idToken = await (await signInWithEmailAndPassword(auth(), email, password)).user.getIdToken();
  } catch (e) { throw explain(e); }
  await api("POST", "/api/session", { idToken, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  await signOut(auth());
}
export async function requestPasswordReset(email: string) {
  try { await sendPasswordResetEmail(auth(), email); } catch (e) {
    // Don't reveal whether an address has an account.
    if (!String((e as { code?: string })?.code).includes("user-not-found")) throw explain(e);
  }
}
export async function changePassword(email: string, current: string, next: string) {
  try {
    const { user } = await signInWithEmailAndPassword(auth(), email, current);
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, current));
    await updatePassword(user, next);
    await signOut(auth());
    // Signing in again keeps this device in and signs every other device out.
    await signIn(email, next);
  } catch (e) {
    const err = explain(e);
    throw err.message.startsWith("Email or password") ? new Error(t("Your current password is incorrect.")) : err;
  }
}
