import { editUserSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { updateUser } from "@/server/users";

export const PUT = route(["admin"], async ({ req, actor, params }) => updateUser(actor, params.id, await body(req, editUserSchema)));
