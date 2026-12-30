"use client";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { PushSettings } from "@/components/push";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { api, refresh, useSubmit } from "@/lib/client";
import { changePassword } from "@/lib/firebase-client";
import { profileSchema } from "@/lib/schemas";
import { ROLE_LABEL } from "@/lib/types";

export default function ProfilePage() {
  const { me, departmentNames } = useMeta();
  const [name, setName] = useState(me.name);
  const { busy, errors, submit } = useSubmit();
  const [pw, setPw] = useState({ current: "", next: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <PageHeader title="Profile" />
      <div className="max-w-xl"><PushSettings /></div>
      <div className="grid max-w-xl gap-5">
        <Card className="p-4 sm:p-5">
          <dl className="mb-5 grid gap-3 sm:grid-cols-2">{[["Email", me.email], ["Role", ROLE_LABEL[me.role]], ...(me.departmentId ? [["Department", departmentNames([me.departmentId])]] : [])].map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl>
          <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if (await submit(profileSchema, { name }, (d) => api("PUT", "/api/profile", d))) { toast.success("Name saved"); await refresh(); } }}>
            <Field label="Name" error={errors.name}>{(p) => <Input {...p} value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} />}</Field>
            <Button type="submit" busy={busy} variant="outline">Save name</Button>
          </form>
        </Card>
        <Card className="p-4 sm:p-5">
          <h2 className="mb-4 text-[17px] font-bold">Change password</h2>
          <form className="grid gap-4" onSubmit={async (e) => {
            e.preventDefault();
            if (pw.next.length < 8) return setError("Use at least 8 characters for the new password.");
            setSaving(true); setError("");
            try { await changePassword(me.email, pw.current, pw.next); setPw({ current: "", next: "" }); toast.success("Password changed"); } catch (err) { setError((err as Error).message); }
            setSaving(false);
          }}>
            <input type="email" autoComplete="username" value={me.email} readOnly hidden />
            <Field label="Current password">{(p) => <Input {...p} type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />}</Field>
            <Field label="New password" hint="At least 8 characters. Your other devices will be signed out.">{(p) => <Input {...p} type="password" autoComplete="new-password" required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />}</Field>
            {error && <p role="alert" className="font-medium text-out">{error}</p>}
            <Button type="submit" busy={saving} variant="outline">Change password</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
