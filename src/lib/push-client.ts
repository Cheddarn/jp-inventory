"use client";
import { t } from "@/lib/i18n";
import { api } from "./client";

export type PushState = "on" | "off" | "blocked" | "install" | "unsupported";

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => window.matchMedia("(display-mode: standalone)").matches;

async function subscription() {
  return (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;
}
export async function pushState(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    // iPhones only allow push for apps added to the Home Screen.
    return isApple() && !installed() ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await subscription()) ? "on" : "off";
}

const save = (s: PushSubscription) => {
  const { endpoint, keys } = s.toJSON();
  return api("POST", "/api/push", { endpoint, keys });
};

export async function turnOnPush() {
  // Ask first: Safari only shows the question while it is still handling the tap.
  if ((await Notification.requestPermission()) !== "granted") throw new Error(t("Notifications are not allowed yet. Turn them on for this site in your browser settings."));
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>("GET", "/api/push");
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const s = (await registration.pushManager.getSubscription())
    ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => {
      throw new Error(t("Your browser couldn't connect to its notification service. Check your internet, then try again."));
    });
  await save(s);
}
export async function turnOffPush() {
  const s = await subscription();
  if (!s) return;
  await api("DELETE", "/api/push", { endpoint: s.endpoint }).catch(() => {});
  await s.unsubscribe();
}
/** Keeps this device linked to whoever is signed in now. */
export async function syncPush() {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  if ((await pushState()) === "on") await save((await subscription())!);
}
