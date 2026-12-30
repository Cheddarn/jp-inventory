"use client";
import { useSyncExternalStore } from "react";
import { Logo } from "./logo";

const never = () => () => {};
/** The screens inside need the browser's language, so the server sends this splash and the browser draws the rest. */
export function ClientOnly({ children }: { children: React.ReactNode }) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return ready ? children : <div className="grid min-h-dvh place-items-center"><Logo className="size-20 animate-pulse" /></div>;
}
