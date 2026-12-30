"use client";
import { amountIn, lang, localeOf, t } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import useSWR, { mutate } from "swr";
import useSWRInfinite from "swr/infinite";
import type { z } from "zod";
import { fieldErrors } from "./schemas";
import type { Page, PhotoKind, PhotoRef } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: Record<string, string> = {}) { super(message); }
}

export async function api<T = unknown>(method: string, url: string, data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method, body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data),
      headers: data === undefined || data instanceof FormData ? undefined : { "Content-Type": "application/json" },
    });
  } catch {
    throw new ApiError(0, t("No connection. Check your internet, then try again."));
  }
  const json = await res.json().catch(() => null);
  if (res.status === 401 && !url.startsWith("/api/session")) {
    window.location.assign("/login");
    throw new ApiError(401, t("Your session has ended. Sign in again."));
  }
  if (!res.ok) {
    throw new ApiError(res.status, json?.error ?? (res.status === 413 ? t("This photo is too large. Choose a smaller one.") : t("Something went wrong. Try again.")), json?.fields);
  }
  return json as T;
}

const get = <T,>(url: string) => api<T>("GET", url);
export const useApi = <T,>(url: string | null, options?: { refreshInterval?: number }) => useSWR<T, ApiError>(url, get, { keepPreviousData: true, ...options });

const CHANGED = "inventory:changed";

/** Loads the next page each time setSize grows. */
export function usePages<T>(url: string) {
  const swr = useSWRInfinite<Page<T>, ApiError>(
    (i, previous) => {
      if (previous && !previous.nextCursor) return null;
      return i === 0 ? url : `${url}${url.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(previous!.nextCursor!)}`;
    },
    get, { revalidateFirstPage: true },
  );
  const reload = swr.mutate;
  useEffect(() => {
    const onChange = () => void reload();
    window.addEventListener(CHANGED, onChange);
    return () => window.removeEventListener(CHANGED, onChange);
  }, [reload]);
  return {
    rows: swr.data?.flatMap((p) => p.rows), error: swr.error, retry: () => swr.mutate(),
    more: Boolean(swr.data?.at(-1)?.nextCursor), loadMore: () => swr.setSize((n) => n + 1),
    loadingMore: swr.isValidating && Boolean(swr.data && swr.size > swr.data.length),
  };
}

/** After any change, everything on screen reloads so no number is ever stale. */
export async function refresh() {
  window.dispatchEvent(new Event(CHANGED));
  await mutate(() => true);
}

/** Validates in the browser, sends, and routes server errors back to the right field. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  async function submit<S extends z.ZodType>(schema: S, data: unknown, send: (d: z.infer<S>) => Promise<unknown>) {
    if (lock.current) return false;
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      const e = fieldErrors(parsed.error, lang());
      setErrors(e);
      toast.error(Object.values(e)[0]);
      return false;
    }
    lock.current = true;
    setBusy(true);
    setErrors({});
    try {
      await send(parsed.data);
      return true;
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(e instanceof Error ? e.message : t("Something went wrong. Try again."));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, errors, submit };
}

export async function attempt(action: () => Promise<unknown>, success: string) {
  try {
    await action();
    toast.success(success);
    await refresh();
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : t("Something went wrong. Try again."));
    return false;
  }
}

/** Shrinks a phone photo before upload: faster on mobile data and within Vercel's size limit. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85));
}

export async function uploadPhoto(file: File, kind: PhotoKind): Promise<PhotoRef> {
  const form = new FormData();
  form.set("kind", kind);
  form.set("file", await shrink(file), "photo.jpg");
  return api<PhotoRef>("POST", "/api/photos", form);
}

const dateTime = new Intl.DateTimeFormat(localeOf(lang()), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dateOnly = new Intl.DateTimeFormat(localeOf(lang()), { day: "numeric", month: "short", year: "numeric" });
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => dateOnly.format(new Date(iso.length === 10 ? `${iso}T12:00:00` : iso));
export const today = () => new Intl.DateTimeFormat("en-CA").format(new Date());
export const formatNumber = (n: number) => n.toLocaleString(lang() === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 2 });
export const amount = (n: number, unit: string) => amountIn(lang(), n, unit);
export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return t("Just now");
  if (s < 3600) return t("{n} min ago", { n: Math.floor(s / 60) });
  if (s < 86400) return t("{n} h ago", { n: Math.floor(s / 3600) });
  return formatDateTime(iso);
}
