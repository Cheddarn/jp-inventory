"use client";
import { t } from "@/lib/i18n";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, refresh, useSubmit } from "@/lib/client";
import { rupiah } from "@/lib/procurement";
import { itemSchema, newItemSchema } from "@/lib/schemas";
import { UNITS, type Item } from "@/lib/types";
import { useMeta } from "./meta";
import { Photo, PhotoButtons, uploadAll, type PickedPhoto } from "./photos";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Field, Input, QuantityInput, Select, Textarea, toNumber } from "./ui/form";

export function ItemForm({ item }: { item?: Item }) {
  const router = useRouter();
  const { departments, categories } = useMeta();
  const [opId] = useState(() => crypto.randomUUID());
  const [f, setF] = useState({
    name: item?.name ?? "", sku: item?.sku ?? "", categoryId: item?.categoryId ?? "", description: item?.description ?? "",
    unit: item?.unit ?? "Pieces", location: item?.location ?? "", supplier: item?.supplier ?? "", price: item?.price != null ? String(item.price) : "", departmentIds: item?.departmentIds ?? ([] as string[]),
    minStock: item ? String(item.minStock) : "", quantity: "0", photoId: item?.photoId ?? null,
  });
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const { busy, errors, submit } = useSubmit();
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  return (
    <form noValidate className="grid gap-5 lg:grid-cols-[1fr_20rem] lg:items-start" onSubmit={async (e) => {
      e.preventDefault();
      const { quantity, ...rest } = f;
      const data = { ...rest, minStock: toNumber(f.minStock), price: f.price.trim() ? Number(f.price) : null };
      const withPhoto = async <T extends { photoId: string | null }>(d: T) => ({ ...d, photoId: photo ? (await uploadAll([photo]))[0].id : d.photoId });
      let id = item?.id;
      const ok = item
        ? await submit(itemSchema, data, async (d) => api("PUT", `/api/items/${item.id}`, await withPhoto(d)))
        : await submit(newItemSchema, { ...data, quantity: toNumber(quantity), opId }, async (d) => { id = (await api<{ id: string }>("POST", "/api/items", await withPhoto(d))).id; });
      if (ok) {
        toast.success(item ? t("Changes saved") : t("{name} added", { name: f.name }));
        await refresh();
        router.replace(`/inventory/${id}`);
      }
    }}>
      <Card className="grid gap-5 p-4 sm:grid-cols-2 sm:p-5">
        <Field label={t("Product name")} error={errors.name} className="sm:col-span-2">{(p) => <Input {...p} value={f.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
        {item
          ? <Field label={t("SKU / item code")} error={errors.sku}>{(p) => <Input {...p} value={f.sku} autoCapitalize="characters" onChange={(e) => set({ sku: e.target.value })} />}</Field>
          : <div className="grid content-start gap-1.5"><span className="text-[15px] font-medium">{t("SKU / item code")}</span><p className="flex h-12 items-center gap-2 rounded-xl bg-primary-soft px-4 text-primary md:h-11"><Sparkles className="size-4" aria-hidden />{t("Created automatically")}</p></div>}
        <Field label={t("Category")} error={errors.categoryId}>{(p) => <Select {...p} value={f.categoryId} onChange={(e) => set({ categoryId: e.target.value })}><option value="">{t("Choose…")}</option>{categories.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}</Select>}</Field>
        <fieldset className="grid gap-1.5 sm:col-span-2">
          <legend className="mb-1.5 text-[15px] font-semibold">{t("Departments that use it")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {departments.map((d) => (
              <label key={d.id} className="flex h-12 cursor-pointer items-center gap-3 rounded-xl bg-muted px-4 has-checked:bg-primary-soft has-checked:font-semibold has-checked:text-primary">
                <input type="checkbox" className="size-5 accent-primary" checked={f.departmentIds.includes(d.id)} onChange={(e) => set({ departmentIds: e.target.checked ? [...f.departmentIds, d.id] : f.departmentIds.filter((x) => x !== d.id) })} />{t(d.name)}
              </label>
            ))}
          </div>
          {errors.departmentIds ? <p className="text-sm font-medium text-out">{errors.departmentIds}</p> : <p className="text-sm text-muted-foreground">{t("Choose both to share one stock between departments")}</p>}
        </fieldset>
        <Field label={t("Unit")} error={errors.unit}>{(p) => <Select {...p} value={f.unit} onChange={(e) => set({ unit: e.target.value as Item["unit"] })}>{UNITS.map((u) => <option key={u} value={u}>{t(u)}</option>)}</Select>}</Field>
        <Field label={t("Storage location")} optional error={errors.location}>{(p) => <Input {...p} value={f.location} placeholder={t("Cabinet A, shelf 2")} onChange={(e) => set({ location: e.target.value })} />}</Field>
        <Field label={t("Price per unit (Rp)")} optional error={errors.price} hint={f.price ? rupiah(Number(f.price)) : t("Used to estimate the cost in the purchase plan")}>{(p) => <Input {...p} inputMode="numeric" value={f.price} onChange={(e) => set({ price: e.target.value.replace(/\D/g, "") })} />}</Field>
        <Field label={t("Supplier")} optional error={errors.supplier}>{(p) => <Input {...p} value={f.supplier} onChange={(e) => set({ supplier: e.target.value })} />}</Field>
        {!item && <Field label={t("Quantity in stock now")} error={errors.quantity}>{(p) => <QuantityInput {...p} value={f.quantity} onChange={(quantity) => set({ quantity })} unit={f.unit} />}</Field>}
        <Field label={t("Minimum stock level")} error={errors.minStock} hint={t("Set this for each item. At or below it, the item counts as low and alerts go out.")}>{(p) => <QuantityInput {...p} value={f.minStock} onChange={(minStock) => set({ minStock })} unit={f.unit} />}</Field>
        <Field label={t("Description")} optional error={errors.description} className="sm:col-span-2">{(p) => <Textarea {...p} value={f.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
        {item && <p className="text-sm text-muted-foreground sm:col-span-2">{t("To change the quantity, use Add stock, Record usage or Adjust on the item page. Every change is kept in its history.")}</p>}
      </Card>
      <div className="grid gap-5">
        <Card className="grid gap-3 p-4 sm:p-5">
          <h2 className="text-[15px] font-semibold">{t("Product photo")}</h2>
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo.url} alt="Preview" className="aspect-square w-full max-w-72 rounded-xl object-cover" />
            : <Photo id={f.photoId} alt={f.name || "Product"} size="full" className="aspect-square w-full max-w-72" />}
          <PhotoButtons onPick={([file]) => setPhoto({ file, url: URL.createObjectURL(file), kind: "product" })} />
          {(photo || f.photoId) && <Button variant="ghost" size="sm" className="justify-self-start text-out" onClick={() => { if (photo) setPhoto(null); else set({ photoId: null }); }}>{photo ? t("Discard new photo") : t("Remove photo")}</Button>}
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <Button type="submit" busy={busy} className="lg:order-first">{item ? t("Save changes") : t("Add item")}</Button>
          <Button variant="outline" className="order-first lg:order-none" onClick={() => router.back()}>{t("Cancel")}</Button>
        </div>
      </div>
    </form>
  );
}
