"use client";
import { t } from "@/lib/i18n";
import { Copy, FlaskConical } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, attempt, refresh, useApi } from "@/lib/client";
import { ROLE_LABEL, type Role } from "@/lib/types";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { ConfirmDialog, Dialog } from "./ui/dialog";

interface Result { password: string; users: { name: string; email: string; role: Role }[]; items: number; photos: number }

export function DemoData() {
  const { data } = useApi<{ loaded: boolean }>("/api/demo");
  const [result, setResult] = useState<Result | null>(null);
  if (!data) return null;
  return (
    <Card className="mt-5 max-w-xl p-5">
      <div className="flex items-start gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><FlaskConical className="size-5" aria-hidden /></span>
        <div><h2 className="font-bold">{t("Demo data")}</h2><p className="mt-0.5 text-[15px] text-muted-foreground">{data.loaded ? t("Sample items, history, requests and staff accounts are loaded. Remove them before real use.") : t("Fill the app with 16 sample items, a month of history, restock requests at every step and 5 staff accounts. You can remove it all later.")}</p></div>
      </div>
      <div className="mt-4 [&>button]:w-full">
        {data.loaded ? (
          <ConfirmDialog destructive trigger={<Button variant="outline" className="text-out">{t("Remove demo data")}</Button>} title={t("Remove all demo data?")} confirm={t("Remove demo data")}
            description={t("Demo items, their history and requests, and the 5 demo accounts are deleted, along with anything you did to those items. Your own items and staff stay.")}
            onConfirm={() => attempt(() => api("DELETE", "/api/demo"), t("Demo data removed"))} />
        ) : (
          <ConfirmDialog trigger={<Button>{t("Load demo data")}</Button>} title={t("Load demo data?")} confirm={t("Load demo data")} description={t("This takes up to half a minute. Your Admin account and anything you already added stay as they are.")}
            onConfirm={async () => { try { setResult(await api<Result>("POST", "/api/demo")); await refresh(); } catch (e) { toast.error((e as Error).message); } }} />
        )}
      </div>
      <Dialog open={result !== null} onOpenChange={(o) => !o && setResult(null)} title={t("Demo data is ready")} description={t("Use these accounts to try each role. The password is shown only once.")}>
        {result && (
          <div className="grid gap-4">
            <ul className="grid gap-3">{result.users.map((u) => <li key={u.email} className="rounded-2xl bg-muted px-4 py-3"><span className="block font-semibold">{u.name}, {t(ROLE_LABEL[u.role])}</span><span className="block text-[15px] break-all">{u.email}</span></li>)}</ul>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-primary px-4 py-3 text-white"><span><span className="block text-sm text-white/80">{t("Password for all five")}</span><span className="text-lg font-bold">{result.password}</span></span>
              <button type="button" aria-label={t("Copy password")} className="grid size-11 place-items-center rounded-full bg-white/15" onClick={() => navigator.clipboard.writeText(result.password).then(() => toast.success(t("Password copied")), () => toast.error(t("Press and hold the password to copy it")))}><Copy className="size-5" /></button></div>
            {result.photos === 0 && <p className="text-sm text-muted-foreground">{t("The product pictures were skipped because Firebase Storage isn't turned on yet.")}</p>}
            <Button variant="outline" onClick={() => setResult(null)}>{t("Done")}</Button>
          </div>
        )}
      </Dialog>
    </Card>
  );
}
