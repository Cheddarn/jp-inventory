import { redirect } from "next/navigation";
import { MetaProvider } from "@/components/meta";
import { Shell } from "@/components/shell";
import { currentActor } from "@/server/auth";
import { getMeta } from "@/server/departments";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await currentActor().catch(() => null);
  if (!actor) redirect("/login");
  return <MetaProvider initial={await getMeta(actor)}><Shell>{children}</Shell></MetaProvider>;
}
