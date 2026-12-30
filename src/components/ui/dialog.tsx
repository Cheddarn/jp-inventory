"use client";
import { t } from "@/lib/i18n";
import { X } from "lucide-react";
import { AlertDialog as Alert, Dialog as D } from "radix-ui";
import { useState } from "react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

const overlay = "fixed inset-0 z-50 bg-[#13251c]/45 animate-fade";
const panel =
  "fixed z-50 bg-card shadow-lift animate-sheet inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[28px] p-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:p-6";

/** Slides up from the bottom on phones, sits in the middle on larger screens. */
export function Dialog({ open, onOpenChange, title, description, children, className }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={overlay} />
        <D.Content className={cn(panel, className)} {...(description ? {} : { "aria-describedby": undefined })}>
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <D.Title className="text-xl font-bold">{title}</D.Title>
              {description && <D.Description asChild><div className="mt-1 text-[15px] text-muted-foreground">{description}</div></D.Description>}
            </div>
            <D.Close className="-mt-1 grid size-10 shrink-0 place-items-center rounded-full bg-muted hover:bg-[#e3eae4]" aria-label={t("Close")}><X className="size-5" /></D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function ConfirmDialog({ trigger, title, description, confirm, onConfirm, destructive }: {
  trigger: React.ReactNode; title: string; description: React.ReactNode; confirm: string; onConfirm: () => Promise<unknown>; destructive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Alert.Root open={open} onOpenChange={(o) => !busy && setOpen(o)}>
      <Alert.Trigger asChild>{trigger}</Alert.Trigger>
      <Alert.Portal>
        <Alert.Overlay className={overlay} />
        <Alert.Content className={cn(panel, "sm:max-w-md")}>
          <Alert.Title className="text-xl font-bold">{title}</Alert.Title>
          <Alert.Description className="mt-2 text-muted-foreground">{description}</Alert.Description>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:flex sm:justify-end">
            <Alert.Cancel asChild><Button variant="outline" disabled={busy}>{t("Cancel")}</Button></Alert.Cancel>
            <Button variant={destructive ? "destructive" : "default"} busy={busy} onClick={async () => {
              setBusy(true);
              try { await onConfirm(); } finally { setBusy(false); setOpen(false); }
            }}>{confirm}</Button>
          </div>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  );
}
