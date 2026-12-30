import { minimumSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { setMinimum } from "@/server/inventory";

export const PUT = route(["admin"], async ({ req, actor, params }) => setMinimum(actor, params.id, (await body(req, minimumSchema)).minStock));
