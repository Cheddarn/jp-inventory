import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { isSetUp } from "@/server/users";
import { SetupForm } from "./form";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  // If Firebase isn't configured yet, /login explains what is missing.
  if (await isSetUp().catch(() => true)) redirect("/login");
  return <AuthFrame title="Set up your clinic" subtitle="This creates the first Admin account and the Physiotherapy and Cleaning Service departments. It can only be done once."><SetupForm /></AuthFrame>;
}
