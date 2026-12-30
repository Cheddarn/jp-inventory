import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { currentActor } from "@/server/auth";
import { getSettings } from "@/server/departments";
import { AppError } from "@/server/errors";
import { adminEmail, isSetUp } from "@/server/users";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

async function load() {
  try {
    const [actor, ready, settings] = await Promise.all([currentActor(), isSetUp(), getSettings()]);
    if (!ready && !adminEmail()) return { problem: "Server setup is incomplete: ADMIN_EMAIL is missing." };
    return { actor, clinicName: settings.clinicName };
  } catch (e) {
    console.error(e);
    return { problem: e instanceof AppError ? e.message : "The database can't be reached. Check that Cloud Firestore is created and the service account belongs to this project." };
  }
}

export default async function LoginPage() {
  const s = await load();
  if (s.problem !== undefined) return <AuthFrame title="Almost ready" subtitle={s.problem}><p>See “Deploy to Vercel” in the README, then redeploy.</p></AuthFrame>;
  if (s.actor) redirect("/dashboard");
  return <AuthFrame title="Sign in" subtitle={s.clinicName}><LoginForm /></AuthFrame>;
}
