"use client";
import { Copy, Zap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, attempt, useApi } from "@/lib/client";
import { t } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { ConfirmDialog } from "./ui/dialog";

/** Shown to Admin until live updates are on. */
export function RealtimeSetup() {
  const { data, mutate } = useApi<{ enabled: boolean; rules: string }>("/api/realtime/rules");
  const [failed, setFailed] = useState(false);
  if (!data) return null;
  return (
    <Card className="mt-5 max-w-xl p-5">
      <div className="flex items-start gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Zap className="size-5" aria-hidden /></span>
        <div><h2 className="font-bold">{data.enabled ? t("Live updates are on") : t("Live updates")}</h2><p className="mt-0.5 text-[15px] text-muted-foreground">{data.enabled ? t("Screens change by themselves the moment someone approves, sends or uses something.") : t("Turn this on once so every screen changes the moment something happens. Until then, screens update every 20 seconds.")}</p></div>
      </div>
      {!data.enabled && (
        <div className="mt-4 [&>button]:w-full">
          <ConfirmDialog trigger={<Button>{t("Turn on live updates")}</Button>} title={t("Turn on live updates?")} confirm={t("Turn on")}
            description={t("This publishes the app's Firestore security rules to your Firebase project and replaces the rules there now. Clinic data stays closed to browsers. Only a change counter can be listened to, and only by signed-in staff.")}
            onConfirm={async () => { if (await attempt(() => api("POST", "/api/realtime/rules"), t("Live updates are on"))) window.location.reload(); else { setFailed(true); await mutate(); } }} />
        </div>
      )}
      {failed && !data.enabled && (
        <div className="mt-4 grid gap-3 rounded-2xl bg-muted p-4 text-[15px]">
          <p>{t("In Firebase, open Firestore Database > Rules, replace everything with these rules, then tap Publish.")}</p>
          <pre className="max-h-48 overflow-auto rounded-xl bg-card p-3 text-xs" lang="en">{data.rules}</pre>
          <Button variant="outline" size="sm" className="bg-card" onClick={() => navigator.clipboard.writeText(data.rules).then(() => toast.success(t("Rules copied")), () => toast.error(t("Press and hold the text to copy it")))}><Copy />{t("Copy rules")}</Button>
        </div>
      )}
    </Card>
  );
}
