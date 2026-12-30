"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-start gap-4 p-6">
      <h1 className="text-2xl font-bold">This page couldn&apos;t load</h1>
      <p className="text-muted-foreground">Your saved data is not affected. Check your connection and try again.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
