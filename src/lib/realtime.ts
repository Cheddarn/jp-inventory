"use client";
import { api, refresh } from "./client";

/** Collects a burst of changes into one reload, and waits while the app is in the background. */
let timer: ReturnType<typeof setTimeout> | undefined;
let missed = false;
function reload() {
  if (document.hidden) { missed = true; return; }
  clearTimeout(timer);
  timer = setTimeout(() => void refresh(), 150);
}

/**
 * Listens for "something changed" and reloads what is on screen. Until the first answer from
 * Firestore, or if it refuses (the rules aren't published yet), it checks every 20 seconds.
 */
export function startRealtime(): () => void {
  let stopped = false;
  let stop = () => {};
  const onVisible = () => { if (!document.hidden && missed) { missed = false; reload(); } };
  document.addEventListener("visibilitychange", onVisible);
  const poll = setInterval(() => { if (!document.hidden) reload(); }, 20_000);

  (async () => {
    const [{ token, scope }, { initializeApp, getApps }, authSdk, store] = await Promise.all([
      api<{ token: string; scope: string }>("GET", "/api/realtime"), import("firebase/app"), import("firebase/auth"), import("firebase/firestore"),
    ]);
    // Its own Firebase app, so it never mixes with the sign-in form's.
    const existing = getApps().find((a) => a.name === "realtime");
    const app = existing ?? initializeApp({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    }, "realtime");
    const auth = existing ? authSdk.getAuth(app) : authSdk.initializeAuth(app, { persistence: authSdk.inMemoryPersistence });
    const firestore = existing ? store.getFirestore(app) : store.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    const authEmulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR, storeEmulator = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR;
    if (!existing && authEmulator) authSdk.connectAuthEmulator(auth, authEmulator, { disableWarnings: true });
    if (!existing && storeEmulator) store.connectFirestoreEmulator(firestore, storeEmulator.split(":")[0], Number(storeEmulator.split(":")[1]));
    await authSdk.signInWithCustomToken(auth, token);
    if (stopped) return;
    let last: number | undefined;
    stop = store.onSnapshot(store.doc(firestore, "signals", scope), (snap) => {
      if (snap.metadata.fromCache) return;
      clearInterval(poll);
      const count = (snap.get("count") as number | undefined) ?? 0;
      if (last !== undefined && count !== last) reload();
      last = count;
    }, (e) => console.info("Live updates are off:", e.code));
  })().catch((e) => console.info("Live updates are off:", e));

  return () => { stopped = true; stop(); clearInterval(poll); clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
}
