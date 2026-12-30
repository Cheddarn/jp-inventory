import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { Role } from "@/lib/types";
import { fieldErrors } from "@/lib/schemas";
import { requireActor, type Actor } from "./auth";
import { AppError, forbidden } from "./errors";
import { renewSession } from "./session";

interface Context<A> { req: NextRequest; actor: A; params: Record<string, string>; query: URLSearchParams }
type RouteArgs = { params: Promise<Record<string, string>> };

/** Browsers always send Origin on writes, so a mismatch means another site is trying to act as the user. */
function assertSameOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let ok = false;
  try { ok = Boolean(origin) && new URL(origin!).host === host; } catch { /* malformed origin */ }
  if (!ok) throw forbidden("This request didn't come from the app. Reload the page and try again.");
}

function toResponse(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.message, fields: e.fields }, { status: e.status });
  if (e instanceof z.ZodError) {
    const fields = fieldErrors(e);
    return NextResponse.json({ error: Object.values(fields)[0] ?? "Check the form", fields }, { status: 422 });
  }
  // Firestore gave up after several retries because many people changed the same record at once.
  if ((e as { code?: unknown })?.code === 10) return NextResponse.json({ error: "Others are updating this item right now. Try again." }, { status: 503 });
  console.error(e);
  return NextResponse.json({ error: "Something went wrong on the server. Nothing was saved. Try again in a moment." }, { status: 500 });
}

async function run(req: NextRequest, work: () => Promise<unknown>) {
  try {
    assertSameOrigin(req);
    const result = await work();
    if (result instanceof Response) return result;
    return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return toResponse(e);
  }
}

/** Signed-in route. With no roles listed, any active user may call it. */
export function route(roles: Role[] | "any", fn: (c: Context<Actor>) => Promise<unknown>) {
  return (req: NextRequest, args: RouteArgs) =>
    run(req, async () => {
      const actor = await requireActor();
      await renewSession();
      if (roles !== "any" && !roles.includes(actor.role)) throw forbidden();
      return fn({ req, actor, params: await args.params, query: req.nextUrl.searchParams });
    });
}

export function publicRoute(fn: (c: Context<null>) => Promise<unknown>) {
  return (req: NextRequest, args: RouteArgs) =>
    run(req, async () => fn({ req, actor: null, params: await args.params, query: req.nextUrl.searchParams }));
}

export async function body<S extends z.ZodType>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  let json: unknown;
  try { json = await req.json(); } catch { throw new AppError(400, "The form data could not be read."); }
  return schema.parse(json);
}
