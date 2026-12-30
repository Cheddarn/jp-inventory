import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { LANG_COOKIE, toLang, translate, type Lang } from "@/lib/i18n";
import type { Role } from "@/lib/types";
import { fieldErrors } from "@/lib/schemas";
import { requireActor, type Actor } from "./auth";
import { AppError, forbidden } from "./errors";
import { announcing } from "./realtime";
import { renewSession } from "./session";

interface Context<A> { lang: Lang; req: NextRequest; actor: A; params: Record<string, string>; query: URLSearchParams }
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

function toResponse(e: unknown, l: Lang) {
  if (e instanceof AppError) {
    const fields = e.fields && Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, translate(l, v)]));
    return NextResponse.json({ error: translate(l, e.message), fields }, { status: e.status });
  }
  if (e instanceof z.ZodError) {
    const fields = fieldErrors(e, l);
    return NextResponse.json({ error: Object.values(fields)[0] ?? translate(l, "Check the form"), fields }, { status: 422 });
  }
  // Firestore gave up after several retries because many people changed the same record at once.
  if ((e as { code?: unknown })?.code === 10) return NextResponse.json({ error: translate(l, "Others are updating this item right now. Try again.") }, { status: 503 });
  console.error(e);
  return NextResponse.json({ error: translate(l, "Something went wrong on the server. Nothing was saved. Try again in a moment.") }, { status: 500 });
}

const langOf = (req: NextRequest) => toLang(req.cookies.get(LANG_COOKIE)?.value);

async function run(req: NextRequest, work: () => Promise<unknown>) {
  try {
    assertSameOrigin(req);
    const result = await work();
    if (result instanceof Response) return result;
    return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return toResponse(e, langOf(req));
  }
}

/** Signed-in route. With no roles listed, any active user may call it. */
export function route(roles: Role[] | "any", fn: (c: Context<Actor>) => Promise<unknown>) {
  return (req: NextRequest, args: RouteArgs) =>
    run(req, async () => {
      const actor = await requireActor();
      await renewSession();
      if (roles !== "any" && !roles.includes(actor.role)) throw forbidden();
      const context = { lang: langOf(req), req, actor, params: await args.params, query: req.nextUrl.searchParams };
      return req.method === "GET" ? fn(context) : announcing(() => fn(context));
    });
}

export function publicRoute(fn: (c: Context<null>) => Promise<unknown>) {
  return (req: NextRequest, args: RouteArgs) =>
    run(req, async () => fn({ lang: langOf(req), req, actor: null, params: await args.params, query: req.nextUrl.searchParams }));
}

export async function body<S extends z.ZodType>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  let json: unknown;
  try { json = await req.json(); } catch { throw new AppError(400, "The form data could not be read."); }
  return schema.parse(json);
}
