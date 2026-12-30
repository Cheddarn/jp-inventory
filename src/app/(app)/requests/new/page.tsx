"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Loaded, PageHeader } from "@/components/common";
import { ItemPicker } from "@/components/item-picker";
import { useMeta } from "@/components/meta";
import { Photo, PhotoPicker, uploadAll, type PickedPhoto } from "@/components/photos";
import { StockBadge, StockGauge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, QuantityInput, Select, Textarea, toNumber } from "@/components/ui/form";
import { amount, api, refresh, useApi, useSubmit } from "@/lib/client";
import { newRequestSchema } from "@/lib/schemas";
import { round2, type Item, type RestockRequest } from "@/lib/types";

export default function NewRequestPage() {
  const params = useSearchParams();
  const { data, error, mutate } = useApi<Item[]>("/api/items");
  const [id, setId] = useState(params.get("item"));
  const item = data?.find((i) => i.id === id);
  return (
    <>
      <PageHeader title={t("Request restock")} description={item ? undefined : t("Choose the item you need.")} />
      <Loaded data={data} error={error} retry={mutate}>
        {(items) => (item ? <RequestForm key={item.id} item={item} onChangeItem={() => setId(null)} /> : <ItemPicker items={[...items].sort((a, b) => Number(a.status === "IN_STOCK") - Number(b.status === "IN_STOCK"))} onPick={(i) => { setId(i.id); window.scrollTo(0, 0); }} />)}
      </Loaded>
    </>
  );
}

function RequestForm({ item, onChangeItem }: { item: Item; onChangeItem: () => void }) {
  const router = useRouter();
  const { isStaff, departments } = useMeta();
  const [opId] = useState(() => crypto.randomUUID());
  const [quantity, setQuantity] = useState(String(Math.max(1, Math.ceil(round2(item.minStock * 2 - item.quantity)))));
  const [reason, setReason] = useState("");
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [departmentId, setDepartmentId] = useState(item.departmentIds[0]);
  const open = useApi<RestockRequest[]>("/api/requests?open=1").data?.find((r) => r.itemId === item.id);
  const { busy, errors, submit } = useSubmit();
  return (
    <form className="grid max-w-2xl gap-5" onSubmit={async (e) => {
      e.preventDefault();
      let created: { id: string; code: string } | undefined;
      const ok = await submit(newRequestSchema, { opId, itemId: item.id, quantityRequested: toNumber(quantity), reason, photos: [], ...(isStaff ? {} : { departmentId }) },
        async (d) => { created = await api("POST", "/api/requests", { ...d, photos: await uploadAll(photos) }); });
      if (ok && created) { toast.success(t("{code} sent to the Manager", { code: created.code })); router.replace(`/requests/${created.id}`); await refresh(); }
    }}>
      <Card className="flex items-center gap-4 p-4">
        <Photo id={item.photoId} alt={item.name} className="size-16 shrink-0" />
        <div className="grid min-w-0 flex-1 gap-2">
          <div className="flex items-start justify-between gap-2"><span className="font-semibold">{item.name}</span><StockBadge status={item.status} /></div>
          <StockGauge item={item} />
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span className="nums">{t("{a} left, min. {n}", { a: amount(item.quantity, item.unit), n: item.minStock })}</span><button type="button" onClick={onChangeItem} className="-my-2 h-10 font-semibold whitespace-nowrap text-primary hover:underline">{t("Change item")}</button></div>
        </div>
      </Card>
      {open && <p className="rounded-xl bg-low-soft px-4 py-3 text-[15px] text-low"><Link className="font-semibold underline" href={`/requests/${open.id}`}>{t("{code} is already open for this item.", { code: open.code })}</Link> {t("Send another only if you need more.")}</p>}
      <Card className="grid gap-5 p-4 sm:p-5">
        <Field label={t("How many do you need?")} error={errors.quantityRequested}>{(p) => <QuantityInput {...p} value={quantity} onChange={setQuantity} unit={item.unit} min={1} />}</Field>
        {!isStaff && <Field label={t("For department")} hint={t("This department will confirm the delivery")} error={errors.departmentId}>{(p) => <Select {...p} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>{departments.filter((d) => item.departmentIds.includes(d.id)).map((d) => <option key={d.id} value={d.id}>{t(d.name)}</option>)}</Select>}</Field>}
        <Field label={t("Reason")} optional error={errors.reason}>{(p) => <Textarea {...p} value={reason} placeholder={t("For example: only one bottle left for this week")} onChange={(e) => setReason(e.target.value)} />}</Field>
        <div className="grid gap-1.5"><span className="text-[15px] font-semibold">{t("Photos")}{" "}<span className="font-normal text-muted-foreground">{t("(optional)")}</span></span><PhotoPicker value={photos} onChange={setPhotos} kinds={["request", "empty", "damaged"]} /></div>
      </Card>
      <Button type="submit" busy={busy}>{t("Send request")}</Button>
    </form>
  );
}
