import { sessionSchema } from "@/lib/schemas";
import { startSession } from "@/server/auth";
import { body, publicRoute } from "@/server/http";
import { closeSession } from "@/server/session";

export const POST = publicRoute(async ({ req }) => {
  const { idToken, timezone } = await body(req, sessionSchema);
  await startSession(idToken, timezone);
});
export const DELETE = publicRoute(() => closeSession());
