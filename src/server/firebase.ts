import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp, type Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { AppError } from "./errors";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const usingEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) throw new AppError(503, "Server setup is incomplete: FIREBASE_SERVICE_ACCOUNT is missing.");
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const key = JSON.parse(json);
    return { projectId: key.project_id, clientEmail: key.client_email, privateKey: String(key.private_key).replace(/\\n/g, "\n") };
  } catch {
    throw new AppError(503, "Server setup is incomplete: FIREBASE_SERVICE_ACCOUNT is not valid JSON.");
  }
}

export function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const storageBucket = process.env.FIREBASE_STORAGE_BUCKET?.replace(/^gs:\/\//, "") || undefined;
  if (usingEmulator) return initializeApp({ projectId, storageBucket });
  const account = serviceAccount();
  return initializeApp({ credential: cert(account), projectId: account.projectId, storageBucket });
}

let firestore: Firestore | undefined;
export function db() {
  return (firestore ??= getFirestore(app()));
}
export const auth = () => getAuth(app());
export function bucket() {
  if (!process.env.FIREBASE_STORAGE_BUCKET) {
    throw new AppError(503, "Photos aren't set up yet: FIREBASE_STORAGE_BUCKET is missing.");
  }
  return getStorage(app()).bucket();
}

export const col = {
  users: () => db().collection("users"),
  departments: () => db().collection("departments"),
  categories: () => db().collection("categories"),
  items: () => db().collection("inventory_items"),
  movements: () => db().collection("stock_movements"),
  requests: () => db().collection("restock_requests"),
  notifications: () => db().collection("notifications"),
  logs: () => db().collection("activity_logs"),
  push: () => db().collection("push_subscriptions"),
  signals: () => db().collection("signals"),
  photos: () => db().collection("photos"),
  system: () => db().collection("system"),
};

export const now = () => Timestamp.now();
export const iso = (t: unknown): string => (t instanceof Timestamp ? t.toDate().toISOString() : "");
export { Timestamp };
