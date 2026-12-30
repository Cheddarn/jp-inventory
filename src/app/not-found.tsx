import { cookies } from "next/headers";
import Link from "next/link";
import { LANG_COOKIE, toLang, translate } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const l = toLang((await cookies()).get(LANG_COOKIE)?.value);
  const t = (s: string) => translate(l, s);
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-start gap-4 p-6">
      <h1 className="text-2xl font-bold">{t("Page not found")}</h1>
      <p className="text-muted-foreground">{t("The link may be old or mistyped.")}</p>
      <Button asChild><Link href="/dashboard">{t("Go to dashboard")}</Link></Button>
    </main>
  );
}
