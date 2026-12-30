"use client";
import { t } from "@/lib/i18n";
import { FileDown } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "./ui/button";

/** The PDF code is large, so it only loads when someone asks for a PDF. */
export function PdfButton({ make, disabled, variant = "outline", label = t("Export PDF") }: { make: (pdf: typeof import("@/lib/pdf")) => Promise<void>; disabled?: boolean; variant?: "default" | "outline"; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button variant={variant} size="sm" busy={busy} disabled={disabled} onClick={async () => {
      setBusy(true);
      try { await make(await import("@/lib/pdf")); toast.success(t("PDF saved to your downloads")); } catch (e) { console.error(e); toast.error(t("The PDF couldn't be made. Check your internet, then try again.")); }
      setBusy(false);
    }}>{!busy && <FileDown />}{label}</Button>
  );
}
