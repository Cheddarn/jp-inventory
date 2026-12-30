"use client";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, QuantityInput, Select, toNumber } from "@/components/ui/form";
import { api, refresh, useSubmit } from "@/lib/client";
import { settingsSchema } from "@/lib/schemas";

export default function SettingsPage() {
  const { settings } = useMeta();
  const [f, setF] = useState({ clinicName: settings.clinicName, timezone: settings.timezone, defaultMinStock: String(settings.defaultMinStock) });
  const { busy, errors, submit } = useSubmit();
  const zones = [...new Set([settings.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])];
  return (
    <>
      <PageHeader title="Settings" />
      <Card className="max-w-xl p-4 sm:p-5">
        <form className="grid gap-5" onSubmit={async (e) => {
          e.preventDefault();
          if (await submit(settingsSchema, { ...f, defaultMinStock: toNumber(f.defaultMinStock) }, (d) => api("PUT", "/api/settings", d))) { toast.success("Settings saved"); await refresh(); }
        }}>
          <Field label="Clinic name" error={errors.clinicName} hint="Shown in the menu and on printed reports">{(p) => <Input {...p} value={f.clinicName} onChange={(e) => setF({ ...f, clinicName: e.target.value })} />}</Field>
          <Field label="Time zone" error={errors.timezone} hint="Decides when a day starts in reports and charts">{(p) => <Select {...p} value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>{zones.map((z) => <option key={z}>{z}</option>)}</Select>}</Field>
          <Field label="Default minimum stock" error={errors.defaultMinStock} hint="Filled in for new items. You can change it on each item.">{(p) => <QuantityInput {...p} unit="units" value={f.defaultMinStock} onChange={(v) => setF({ ...f, defaultMinStock: v })} />}</Field>
          <Button type="submit" busy={busy}>Save settings</Button>
        </form>
      </Card>
    </>
  );
}
