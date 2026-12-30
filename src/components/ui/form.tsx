"use client";
import { Minus, Plus } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { allowsDecimals, round2 } from "@/lib/types";

const control =
  "w-full rounded-lg border border-input bg-card px-3.5 text-base placeholder:text-muted-foreground/70 transition-colors hover:border-[#a9b7c7] focus-visible:border-primary aria-[invalid=true]:border-out disabled:bg-muted disabled:text-muted-foreground";

export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(control, "h-12 md:h-11", className)} {...p} />;
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => <textarea rows={3} className={cn(control, "py-3", className)} {...p} />;
export const Select = ({ className, ...p }: React.ComponentProps<"select">) => <select className={cn(control, "h-12 md:h-11", className)} {...p} />;

/** Label, control, hint and error, wired together for screen readers. */
export function Field({ label, hint, error, optional, className, children }: {
  label: string; hint?: React.ReactNode; error?: string; optional?: boolean; className?: string;
  children: (p: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-[15px] font-semibold">
        {label}{optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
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
  const side = "grid size-12 shrink-0 place-items-center rounded-lg border border-input bg-card hover:bg-muted active:bg-border";
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={side} onClick={() => step(-1)} aria-label="One less"><Minus className="size-5" /></button>
      <div className="relative flex-1">
        <input
          {...props} value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))}
          inputMode={allowsDecimals(unit) ? "decimal" : "numeric"} autoComplete="off"
          className={cn(control, "nums h-12 px-3 text-center text-xl font-bold")}
        />
      </div>
      <button type="button" className={side} onClick={() => step(1)} aria-label="One more"><Plus className="size-5" /></button>
      <span className="min-w-14 text-[15px] text-muted-foreground">{unit.toLowerCase()}</span>
    </div>
  );
}
