"use client";
import { t } from "@/lib/i18n";
import { useState } from "react";
import { toast } from "sonner";
import { amount, api, refresh, today, useSubmit } from "@/lib/client";
import { movementSchema } from "@/lib/schemas";
import { round2, stockStatus, type Item } from "@/lib/types";
import { useMeta } from "./meta";
import { Photo } from "./photos";
import { StockBadge, StockGauge } from "./stock";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, QuantityInput, Select, Textarea, toNumber } from "./ui/form";

export type StockAction = "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT";
const COPY = {
  STOCK_IN: { title: t("Add stock"), label: t("Quantity received"), save: t("Add to stock"), done: t("Stock added") },
  STOCK_OUT: { title: t("Record usage"), label: t("Quantity used"), save: t("Record usage"), done: t("Usage recorded") },
  ADJUSTMENT: { title: t("Adjust stock"), label: t("Actual quantity on the shelf"), save: t("Save adjustment"), done: t("Stock adjusted") },
};

export function MovementDialog({ item, action, onClose }: { item: Item; action: StockAction | null; onClose: () => void }) {
  return (
    <Dialog open={action !== null} onOpenChange={(o) => !o && onClose()} title={action ? COPY[action].title : ""}>
      {action && <MovementForm key={`${item.id}${action}`} item={item} action={action} onDone={onClose} />}
    </Dialog>
  );
}

function MovementForm({ item, action, onDone }: { item: Item; action: StockAction; onDone: () => void }) {
  const { isStaff, departments } = useMeta();
  const [opId] = useState(() => crypto.randomUUID());
  const [quantity, setQuantity] = useState(action === "ADJUSTMENT" ? String(item.quantity) : "1");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(today);
  const shared = !isStaff && item.departmentIds.length > 1;
  const [departmentId, setDepartmentId] = useState(item.departmentIds[0]);
  const { busy, errors, submit } = useSubmit();
  const copy = COPY[action];
  const n = toNumber(quantity);
  const after = Number.isNaN(n) ? item.quantity : action === "ADJUSTMENT" ? n : round2(item.quantity + (action === "STOCK_IN" ? n : -n));
  const tooMany = after < 0;
  const status = stockStatus(after, item.minStock);

  return (
    <form className="grid gap-5" onSubmit={async (e) => {
      e.preventDefault();
      const common = { type: action, opId, itemId: item.id, notes, ...(isStaff ? {} : { departmentId }) };
      const data = action === "ADJUSTMENT" ? { ...common, newQuantity: n } : { ...common, quantity: n, ...(action === "STOCK_IN" ? { transactionDate: date } : {}) };
      if (await submit(movementSchema, data, (d) => api("POST", "/api/movements", d))) {
        toast.success(`${copy.done}. ${t("{name}: {a} left.", { name: item.name, a: amount(after, item.unit) })}`);
        onDone();
        await refresh();
      }
    }}>
      <div className="flex items-center gap-3 rounded-xl bg-background p-3">
        <Photo id={item.photoId} alt={item.name} className="size-14 shrink-0" />
        <div className="min-w-0"><p className="font-semibold">{item.name}</p><p className="text-[15px] text-muted-foreground">{t("{a} in stock now", { a: amount(item.quantity, item.unit) })}</p></div>
      </div>
      <Field label={copy.label} error={errors.quantity ?? errors.newQuantity ?? (tooMany ? t("Only {a} in stock", { a: amount(item.quantity, item.unit) }) : undefined)}>
        {(p) => <QuantityInput {...p} value={quantity} onChange={setQuantity} unit={item.unit} min={action === "ADJUSTMENT" ? 0 : 1} />}
      </Field>
      {!tooMany && (
        <div className="grid gap-2" aria-live="polite">
          <div className="flex items-center justify-between text-[15px]"><span>{t("After this:")} <strong className="nums">{amount(after, item.unit)}</strong></span><StockBadge status={status} /></div>
          <StockGauge item={{ ...item, quantity: after, status }} />
        </div>
      )}
      {shared && (
        <Field label={t("Department")} error={errors.departmentId}>
          {(p) => <Select {...p} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>{departments.filter((d) => item.departmentIds.includes(d.id)).map((d) => <option key={d.id} value={d.id}>{t(d.name)}</option>)}</Select>}
        </Field>
      )}
      {action === "STOCK_IN" && <Field label={t("Date received")} error={errors.transactionDate}>{(p) => <Input {...p} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />}</Field>}
      <Field label={action === "ADJUSTMENT" ? t("Reason for the adjustment") : t("Notes")} optional={action !== "ADJUSTMENT"} error={errors.notes}>
        {(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={action === "ADJUSTMENT" ? t("For example: shelf count found 2 missing") : ""} />}
      </Field>
      <Button type="submit" busy={busy} disabled={tooMany}>{copy.save}</Button>
    </form>
  );
}
