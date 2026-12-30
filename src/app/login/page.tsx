import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { LANG_COOKIE, toLang, translate } from "@/lib/i18n";
import { currentActor } from "@/server/auth";
import { getSettings } from "@/server/departments";
import { AppError } from "@/server/errors";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

async function load() {
  try {
    const [actor, settings] = await Promise.all([currentActor(), getSettings()]);
    return { actor, clinicName: settings.clinicName };
  } catch (e) {
    console.error(e);
    return { problem: e instanceof AppError ? e.message : "The database can't be reached. Check that Cloud Firestore is created and the service account belongs to this project." };
  }
}

export default async function LoginPage() {
  const l = toLang((await cookies()).get(LANG_COOKIE)?.value);
  const s = await load();
  if (s.problem !== undefined) return <AuthFrame title={translate(l, "Almost ready")} subtitle={translate(l, s.problem)}><p>{translate(l, "See “Deploy to Vercel” in the README, then redeploy.")}</p></AuthFrame>;
  if (s.actor) redirect("/dashboard");
  return <AuthFrame title={translate(l, "Sign in")} subtitle={s.clinicName}><LoginForm lang={l} /></AuthFrame>;
}
