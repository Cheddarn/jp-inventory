import { transitionSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { getRequest, transitionRequest } from "@/server/requests";

export const GET = route("any", ({ actor, params }) => getRequest(actor, params.id));
export const POST = route("any", async ({ req, actor, params }) => transitionRequest(actor, params.id, await body(req, transitionSchema)));
