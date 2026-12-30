"use client";
import { t } from "@/lib/i18n";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { DemoData } from "@/components/demo";
import { useMeta } from "@/components/meta";
import { RealtimeSetup } from "@/components/realtime";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { api, refresh, useSubmit } from "@/lib/client";
import { settingsSchema } from "@/lib/schemas";

export default function SettingsPage() {
  const { settings } = useMeta();
  const [f, setF] = useState({ clinicName: settings.clinicName, timezone: settings.timezone });
  const { busy, errors, submit } = useSubmit();
  const zones = [...new Set([settings.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])];
  return (
    <>
      <PageHeader title={t("Settings")} />
      <Card className="max-w-xl p-4 sm:p-5">
        <form className="grid gap-5" onSubmit={async (e) => {
          e.preventDefault();
          if (await submit(settingsSchema, f, (d) => api("PUT", "/api/settings", d))) { toast.success(t("Settings saved")); await refresh(); }
        }}>
          <Field label={t("Clinic name")} error={errors.clinicName} hint={t("Shown in the menu and on printed reports")}>{(p) => <Input {...p} value={f.clinicName} onChange={(e) => setF({ ...f, clinicName: e.target.value })} />}</Field>
          <Field label={t("Time zone")} error={errors.timezone} hint={t("Decides when a day starts in reports and charts")}>{(p) => <Select {...p} value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>{zones.map((z) => <option key={z}>{z}</option>)}</Select>}</Field>
          <Button type="submit" busy={busy}>{t("Save settings")}</Button>
        </form>
      </Card>
      <RealtimeSetup />
      <DemoData />
    </>
  );
}
