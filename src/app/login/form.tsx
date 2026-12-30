"use client";
import { useState } from "react";
import { toast } from "sonner";
import { LanguageSwitch } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { translate, type Lang } from "@/lib/i18n";
import { requestPasswordReset, signIn } from "@/lib/firebase-client";

export function LoginForm({ lang }: { lang: Lang }) {
  const t = (s: string) => translate(lang, s);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className="grid gap-5" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError("");
      try {
        await signIn(email.trim(), password);
        window.location.assign("/dashboard");
      } catch (err) {
        setError((err as Error).message);
        setBusy(false);
      }
    }}>
      <Field label={t("Email")}>{(p) => <Input {...p} type="email" name="email" autoComplete="username" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Field label={t("Password")}>{(p) => <Input {...p} type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      {error && <p role="alert" className="rounded-lg bg-out-soft px-3.5 py-3 text-[15px] font-medium text-out">{error}</p>}
      <Button type="submit" busy={busy}>{t("Sign in")}</Button>
      <button type="button" className="-my-2 h-11 justify-self-start text-[15px] font-semibold text-primary hover:underline" onClick={async () => {
        if (!email.trim()) return setError(t("Enter your email above first, then tap “Forgot password?” again."));
        setError("");
        try {
          await requestPasswordReset(email.trim());
          toast.success(t("If that email has an account, a reset link is on its way."));
        } catch (err) { setError((err as Error).message); }
      }}>{t("Forgot password?")}</button>
      <p className="border-t pt-5 text-[15px] text-muted-foreground">{t("Need an account? Ask your clinic's Admin to add you.")}</p>
      <LanguageSwitch value={lang} />
    </form>
  );
}
