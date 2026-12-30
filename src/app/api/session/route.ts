import { cookies } from "next/headers";
import { sessionSchema } from "@/lib/schemas";
import { SESSION_COOKIE, startSession } from "@/server/auth";
import { body, publicRoute } from "@/server/http";

export const POST = publicRoute(async ({ req }) => {
  const { idToken, timezone } = await body(req, sessionSchema);
  return startSession(idToken, timezone);
});
export const DELETE = publicRoute(async () => { (await cookies()).delete(SESSION_COOKIE); });
