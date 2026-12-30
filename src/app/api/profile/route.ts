import { affects } from "@/server/realtime";
import { profileSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { renameSelf } from "@/server/users";

export const PUT = route("any", async ({ req, actor }) => {
  affects("everyone");
  return renameSelf(actor, (await body(req, profileSchema)).name);
});
