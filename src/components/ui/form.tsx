"use client";
import { t } from "@/lib/i18n";
import { Minus, Plus } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { allowsDecimals, round2 } from "@/lib/types";

const control =
  "w-full rounded-xl border border-transparent bg-muted px-4 text-base placeholder:text-muted-foreground/75 transition-colors hover:bg-[#e8eee9] focus-visible:border-primary focus-visible:bg-card aria-[invalid=true]:border-out aria-[invalid=true]:bg-out-soft disabled:text-muted-foreground";

export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(control, "h-12 md:h-11", className)} {...p} />;
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => <textarea rows={3} className={cn(control, "py-3", className)} {...p} />;
export const Select = ({ className, ...p }: React.ComponentProps<"select">) => <select className={cn(control, "select h-12 md:h-11", className)} {...p} />;

/** Label, control, hint and error, wired together for screen readers. */
export function Field({ label, hint, error, optional, className, children }: {
  label: string; hint?: React.ReactNode; error?: string; optional?: boolean; className?: string;
  children: (p: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-[15px] font-medium">
        {label}{optional && <span className="font-normal text-muted-foreground">{" "}{t("(optional)")}</span>}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cn("text-sm", error ? "font-medium text-out" : "text-muted-foreground")}>{note}</p>}
    </div>
  );
}

export const toNumber = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")));

/** Big minus and plus buttons around a number, for one-handed use on a phone. */
export function QuantityInput({ value, onChange, unit, min = 0, ...props }: {
  value: string; onChange: (v: string) => void; unit: string; min?: number;
  id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string; autoFocus?: boolean;
}) {
  const step = (d: number) => {
    const n = toNumber(value);
    onChange(String(Math.max(min, round2((Number.isNaN(n) ? 0 : n) + d))));
  };
  const side = "grid size-12 shrink-0 place-items-center rounded-xl bg-muted hover:bg-[#e3eae4] active:scale-95 transition-transform";
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={side} onClick={() => step(-1)} aria-label={t("One less")}><Minus className="size-5" /></button>
      <div className="relative flex-1">
        <input
          {...props} value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))}
          inputMode={allowsDecimals(unit) ? "decimal" : "numeric"} autoComplete="off"
          className={cn(control, "nums h-12 px-3 text-center text-xl font-bold")}
        />
      </div>
      <button type="button" className={side} onClick={() => step(1)} aria-label={t("One more")}><Plus className="size-5" /></button>
      <span className="min-w-14 text-[15px] text-muted-foreground">{t(unit).toLowerCase()}</span>
    </div>
  );
}
