"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, useSubmit } from "@/lib/client";
import { signIn } from "@/lib/firebase-client";
import { setupSchema } from "@/lib/schemas";

const FIELDS = [
  ["clinicName", "Clinic name", "text", "organization", undefined],
  ["name", "Your name", "text", "name", undefined],
  ["email", "Your email", "email", "username", undefined],
  ["password", "Password", "password", "new-password", "At least 8 characters"],
  ["setupKey", "Setup key", "password", "off", "The SETUP_KEY value you added in Vercel"],
] as const;

export function SetupForm() {
  const [form, setForm] = useState<Record<string, string>>({ clinicName: "", name: "", email: "", password: "", setupKey: "" });
  const { busy, errors, submit } = useSubmit();
  return (
    <form className="grid gap-5" noValidate onSubmit={async (e) => {
      e.preventDefault();
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (await submit(setupSchema, { ...form, email: form.email.trim(), timezone }, (d) => api("POST", "/api/setup", d))) {
        await signIn(form.email.trim(), form.password).catch(() => {});
        window.location.assign("/dashboard");
      }
    }}>
      {FIELDS.map(([key, label, type, autoComplete, hint]) => (
        <Field key={key} label={label} hint={hint} error={errors[key]}>
          {(p) => <Input {...p} type={type} name={key} autoComplete={autoComplete} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
        </Field>
      ))}
      <Button type="submit" busy={busy}>Create Admin account</Button>
    </form>
  );
}
