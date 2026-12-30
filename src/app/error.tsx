"use client";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-start gap-4 p-6">
      <h1 className="text-2xl font-bold">{t("This page couldn't load")}</h1>
      <p className="text-muted-foreground">{t("Your saved data is not affected. Check your connection and try again.")}</p>
      <Button onClick={reset}>{t("Try again")}</Button>
    </main>
  );
}
