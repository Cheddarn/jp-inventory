"use client";
import { t } from "@/lib/i18n";
import { Camera, ImagePlus, Package, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { uploadPhoto } from "@/lib/client";
import { PHOTO_LABEL, type PhotoKind, type PhotoRef } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Select } from "./ui/form";
import { Dialog } from "./ui/dialog";

/** A stored photo, or a neutral placeholder when there is none. */
export function Photo({ id, alt, size = "thumb", className }: { id: string | null | undefined; alt: string; size?: "thumb" | "full"; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!id || failed === id) {
    return <span className={cn("grid place-items-center overflow-hidden rounded-2xl bg-primary-soft text-[#7fa58d]", className)} role="img" aria-label={`${alt}, ${t("no photo")}`}><Package className="size-2/5 max-h-14" aria-hidden /></span>;
  }
  // Already resized and converted to WebP by the server, and private to the signed-in user, so next/image would add nothing.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/photos/${id}?size=${size}`} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(id)} className={cn("rounded-2xl bg-muted object-cover", className)} />;
}

/** Thumbnails that open full size. */
export function PhotoStrip({ photos }: { photos: PhotoRef[] }) {
  const [open, setOpen] = useState<PhotoRef | null>(null);
  if (!photos.length) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {photos.map((p) => (
        <button key={p.id} type="button" onClick={() => setOpen(p)} className="grid gap-1 text-left">
          <Photo id={p.id} alt={t(PHOTO_LABEL[p.kind])} className="size-24" />
          {p.kind !== "product" && <span className="text-[13px] text-muted-foreground">{t(PHOTO_LABEL[p.kind])}</span>}
        </button>
      ))}
      <Dialog open={Boolean(open)} onOpenChange={(o) => !o && setOpen(null)} title={open ? t(PHOTO_LABEL[open.kind]) : ""} className="sm:max-w-3xl">
        {open && <Photo id={open.id} alt={t(PHOTO_LABEL[open.kind])} size="full" className="mx-auto max-h-[70dvh] w-auto max-w-full object-contain" />}
      </Dialog>
    </div>
  );
}

export interface PickedPhoto { file: File; url: string; kind: PhotoKind; uploaded?: PhotoRef }

const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Separate camera and gallery buttons, because one combined picker hides the camera on some phones. */
export function PhotoButtons({ onPick, multiple }: { onPick: (files: File[]) => void; multiple?: boolean }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const change = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    const good = files.filter((f) => TYPES.includes(f.type) && f.size <= 25 * 1024 * 1024);
    if (good.length < files.length) toast.error(t("Use JPG, PNG or WEBP photos under 25 MB."));
    if (good.length) onPick(good);
  };
  const style = "flex h-20 flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl bg-muted text-[15px] font-semibold hover:bg-primary-soft";
  return (
    <div className="flex gap-3">
      <button type="button" className={cn(style, "md:hidden")} onClick={() => camera.current?.click()}><Camera className="size-6 text-primary" />{t("Take photo")}</button>
      <button type="button" className={style} onClick={() => gallery.current?.click()}><ImagePlus className="size-6 text-primary" />{t("Choose photo")}</button>
      <input ref={camera} type="file" accept={TYPES.join(",")} capture="environment" hidden onChange={change} data-testid="camera" />
      <input ref={gallery} type="file" accept={TYPES.join(",")} multiple={multiple} hidden onChange={change} data-testid="gallery" />
    </div>
  );
}

/** Up to three photos with previews. They upload when the form is sent, not before. */
export function PhotoPicker({ value, onChange, kinds, max = 3 }: { value: PickedPhoto[]; onChange: (p: PickedPhoto[]) => void; kinds: PhotoKind[]; max?: number }) {
  const latest = useRef(value);
  useEffect(() => { latest.current = value; });
  useEffect(() => () => latest.current.forEach((p) => URL.revokeObjectURL(p.url)), []);
  return (
    <div className="grid gap-3">
      {value.map((p, i) => (
        <div key={p.url} className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt={t("Photo {n}", { n: i + 1 })} className="size-20 rounded-xl object-cover" />
          <div className="flex-1">
            {kinds.length > 1
              ? <Select aria-label={t("What photo {n} shows", { n: i + 1 })} value={p.kind} onChange={(e) => onChange(value.map((x) => (x === p ? { file: p.file, url: p.url, kind: e.target.value as PhotoKind } : x)))}>
                  {kinds.map((k) => <option key={k} value={k}>{t(PHOTO_LABEL[k])}</option>)}
                </Select>
              : <span className="text-muted-foreground">{t(PHOTO_LABEL[p.kind])}</span>}
          </div>
          <button type="button" aria-label={t("Remove photo {n}", { n: i + 1 })} onClick={() => { URL.revokeObjectURL(p.url); onChange(value.filter((x) => x !== p)); }} className="grid size-11 place-items-center rounded-lg hover:bg-muted"><X className="size-5" /></button>
        </div>
      ))}
      {value.length < max && (
        <PhotoButtons multiple={max - value.length > 1} onPick={(files) => {
          if (files.length > max - value.length) toast.error(t("You can add up to {n} photos.", { n: max }));
          onChange([...value, ...files.slice(0, max - value.length).map((file) => ({ file, url: URL.createObjectURL(file), kind: kinds[0] }))]);
        }} />
      )}
    </div>
  );
}

/** Uploads what hasn't been uploaded yet, so retrying a failed form never sends a photo twice. */
export async function uploadAll(photos: PickedPhoto[]): Promise<PhotoRef[]> {
  return Promise.all(photos.map(async (p) => (p.uploaded ??= await uploadPhoto(p.file, p.kind))));
}
