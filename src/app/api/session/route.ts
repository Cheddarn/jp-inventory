import { cookies } from "next/headers";
import { z } from "zod";
import { SESSION_COOKIE, startSession } from "@/server/auth";
import { body, publicRoute } from "@/server/http";

export const POST = publicRoute(async ({ req }) => startSession((await body(req, z.object({ idToken: z.string().min(1).max(5000) }))).idToken));
export const DELETE = publicRoute(async () => { (await cookies()).delete(SESSION_COOKIE); });
