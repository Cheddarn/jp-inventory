"use client";
import { Languages } from "lucide-react";
import { switchLang, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Each language is written in its own words, so people can find theirs. */
export function LanguageSwitch({ value, className }: { value: Lang; className?: string }) {
  return (
    <div role="group" aria-label="Bahasa / Language" className={cn("flex items-center gap-1 rounded-xl bg-muted p-1", className)}>
      <Languages className="mx-2.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      {([["id", "Indonesia"], ["en", "English"]] as const).map(([l, label]) => (
        <button key={l} type="button" lang={l} aria-pressed={value === l} onClick={() => value !== l && switchLang(l)} className={cn("h-10 flex-1 rounded-lg px-4 text-[15px] font-semibold", value === l ? "bg-card text-primary shadow-card" : "text-muted-foreground")}>{label}</button>
      ))}
    </div>
  );
}
