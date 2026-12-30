import "server-only";
import { randomUUID } from "node:crypto";
import type { Transaction } from "firebase-admin/firestore";
import sharp from "sharp";
import { isManagement, PHOTO_KINDS, type PhotoKind, type PhotoRef } from "@/lib/types";
import type { Actor } from "./auth";
import { AppError, forbidden, notFound } from "./errors";
import { bucket, col, now } from "./firebase";

/** Vercel rejects request bodies above 4.5 MB. The browser shrinks photos well below this first. */
const MAX_BYTES = 4 * 1024 * 1024;
const FORMATS = new Set(["jpeg", "png", "webp"]);
const path = (id: string, size: "full" | "thumb") => `photos/${id}/${size}.webp`;

/** Makes and stores the full and list versions of a picture, and returns its new id. */
export async function storeImage(input: Buffer): Promise<string> {
  let full: Buffer, thumb: Buffer;
  try {
    const upright = sharp(input, { limitInputPixels: 50_000_000 }).rotate();
    [full, thumb] = await Promise.all([
      upright.clone().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
      upright.clone().resize(320, 320, { fit: "cover" }).webp({ quality: 72 }).toBuffer(),
    ]);
  } catch {
    throw new AppError(415, "Use a JPG, PNG or WEBP photo.");
  }
  const id = randomUUID();
  const save = (size: "full" | "thumb", data: Buffer) =>
    bucket().file(path(id, size)).save(data, { resumable: false, contentType: "image/webp" });
  try {
    await Promise.all([save("full", full), save("thumb", thumb)]);
  } catch (e) {
    console.error(e);
    throw new AppError(502, "The photo could not be stored. Check that Firebase Storage is turned on, then try again.");
  }
  return id;
}

/** Re-encodes every upload: proves it really is an image, strips GPS data, and makes a small list version. */
export async function uploadPhoto(actor: Actor, file: File, kind: string) {
  if (!PHOTO_KINDS.includes(kind as PhotoKind)) throw new AppError(422, "Unknown photo type.");
  if (kind === "product" && actor.role !== "admin") throw forbidden("Only an Admin can change product photos.");
  if (actor.role === "manager") throw forbidden("Managers don't upload photos.");
  if (file.size > MAX_BYTES) throw new AppError(413, "This photo is larger than 4 MB. Choose a smaller one.");
  const input = Buffer.from(await file.arrayBuffer());
  const format = await sharp(input, { limitInputPixels: 50_000_000 }).metadata().then((m) => m.format, () => undefined);
  if (!format || !FORMATS.has(format)) throw new AppError(415, "Use a JPG, PNG or WEBP photo.");
  const id = await storeImage(input);
  await col.photos().doc(id).set({ kind, uploadedBy: actor.id, departmentIds: [], attached: false, createdAt: now() });
  return { id, kind: kind as PhotoKind };
}

/** Call with the other reads. Confirms the photos exist, belong to this user, and aren't used elsewhere. */
export async function checkPhotos(tx: Transaction, actor: Actor, refs: PhotoRef[], kinds: PhotoKind[]) {
  if (new Set(refs.map((r) => r.id)).size !== refs.length) throw new AppError(422, "The same photo was added twice.");
  for (const r of refs) {
    const d = (await tx.get(col.photos().doc(r.id))).data();
    if (!d || d.uploadedBy !== actor.id || d.attached || d.kind !== r.kind || !kinds.includes(r.kind)) {
      throw new AppError(422, "A photo could not be attached. Remove it and add it again.");
    }
  }
}
export function attachPhotos(tx: Transaction, refs: PhotoRef[], departmentIds: string[]) {
  for (const r of refs) tx.update(col.photos().doc(r.id), { attached: true, departmentIds });
}

export async function readPhoto(actor: Actor, id: string, size: "full" | "thumb") {
  const d = (await col.photos().doc(id).get()).data();
  if (!d) throw notFound("Photo");
  const allowed = isManagement(actor.role) || d.uploadedBy === actor.id || (actor.departmentId && d.departmentIds.includes(actor.departmentId));
  if (!allowed) throw forbidden();
  const [data] = await bucket().file(path(id, size)).download();
  return data;
}

/** Removes a photo nobody has attached yet, for example after a form failed to save. */
export async function discardUpload(actor: Actor, id: string) {
  const d = (await col.photos().doc(id).get()).data();
  if (!d) return;
  if (d.uploadedBy !== actor.id || d.attached) throw forbidden();
  await deletePhoto(id);
}

export async function deletePhoto(id: string) {
  await Promise.allSettled([
    bucket().file(path(id, "full")).delete({ ignoreNotFound: true }),
    bucket().file(path(id, "thumb")).delete({ ignoreNotFound: true }),
  ]);
  await col.photos().doc(id).delete();
}
