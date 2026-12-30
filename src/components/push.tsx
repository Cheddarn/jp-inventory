"use client";
import { BellRing, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push-client";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void pushState().then(setState).catch(() => setState("unsupported")); }, []);
  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try { await action(); toast.success(done); } catch (e) { toast.error((e as Error).message); }
    setState(await pushState());
    setBusy(false);
  }
  return { state, busy, turnOn: () => run(turnOnPush, "Push notifications are on"), turnOff: () => run(turnOffPush, "Push notifications are off"), run };
}

const COPY: Record<PushState, string> = {
  on: "This device gets an alert even when the app is closed.",
  off: "Get an alert on this device for requests, deliveries and low stock, even when the app is closed.",
  blocked: "Notifications are blocked for this site. Allow them in your browser's site settings, then reload.",
  install: "On iPhone and iPad, first add this app to your Home Screen: tap Share, then Add to Home Screen. Open it from there and turn notifications on.",
  unsupported: "This browser doesn't support push notifications. Use Chrome, Edge, Firefox or Safari.",
};

/** The full control, on the Notifications and Profile pages. */
export function PushSettings() {
  const { state, busy, turnOn, turnOff, run } = usePush();
  if (!state) return null;
  return (
    <Card className="mb-5 flex flex-wrap items-center gap-4 p-4 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><BellRing className="size-5" aria-hidden /></span>
      <div className="min-w-0 flex-1 basis-56"><h2 className="font-bold">Push notifications{state === "on" ? " are on" : ""}</h2><p className="text-[15px] text-muted-foreground">{COPY[state]}</p></div>
      {state === "off" && <Button className="w-full sm:w-auto" busy={busy} onClick={turnOn}>Turn on</Button>}
      {state === "on" && (
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Button size="sm" busy={busy} onClick={() => run(async () => {
            const { delivered } = await api<{ delivered: number }>("POST", "/api/push/test");
            if (!delivered) throw new Error("The test couldn't be delivered. Turn notifications off and on again.");
          }, "Test sent. It should appear in a few seconds.")}>Send a test</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={turnOff}>Turn off</Button>
        </div>
      )}
    </Card>
  );
}

const KEY = "push-prompt-dismissed";
/** A one-time nudge on the dashboard. */
export function PushPrompt() {
  const { state, busy, turnOn } = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(localStorage.getItem(KEY) === "1"); } catch { setHidden(false); } }, []);
  if (hidden || (state !== "off" && state !== "install")) return null;
  return (
    <Card className="flex items-start gap-3.5 p-4 sm:items-center sm:px-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><BellRing className="size-5" aria-hidden /></span>
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <p className="flex-1 text-[15px]">{state === "install" ? COPY.install : <><strong className="block text-base">Get alerts on this phone</strong>Requests, deliveries and low stock, even when the app is closed.</>}</p>
        {state === "off" && <Button size="sm" className="mt-3 sm:mt-0" busy={busy} onClick={turnOn}>Turn on notifications</Button>}
      </div>
      <button type="button" aria-label="Dismiss" className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted sm:mt-0" onClick={() => { setHidden(true); try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ } }}><X className="size-5" /></button>
    </Card>
  );
}
