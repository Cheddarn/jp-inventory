import { z } from "zod";
import { pushSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { publicKey, subscribe, unsubscribe } from "@/server/push";

export const GET = route("any", async () => ({ publicKey: await publicKey() }));
export const POST = route("any", async ({ req, actor }) => subscribe(actor, await body(req, pushSchema)));
export const DELETE = route("any", async ({ req, actor }) => unsubscribe(actor, (await body(req, z.object({ endpoint: z.url().max(1000) }))).endpoint));
