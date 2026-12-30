import { newUserSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { createUser, listUsers } from "@/server/users";

export const GET = route(["admin"], () => listUsers());
export const POST = route(["admin"], async ({ req, actor }) => createUser(actor, await body(req, newUserSchema)));
