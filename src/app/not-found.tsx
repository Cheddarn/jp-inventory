import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-start gap-4 p-6">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-muted-foreground">The link may be old or mistyped.</p>
      <Button asChild><Link href="/dashboard">Go to dashboard</Link></Button>
    </main>
  );
}
