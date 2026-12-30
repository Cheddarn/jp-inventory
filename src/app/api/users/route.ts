import { affects } from "@/server/realtime";
import { newUserSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { createUser, listUsers } from "@/server/users";

export const GET = route(["admin"], () => listUsers());
export const POST = route(["admin"], async ({ req, actor }) => {
  affects("everyone");
  return createUser(actor, await body(req, newUserSchema));
});
