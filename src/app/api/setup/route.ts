import { setupSchema } from "@/lib/schemas";
import { body, publicRoute } from "@/server/http";
import { runSetup } from "@/server/users";

export const POST = publicRoute(async ({ req }) => runSetup(await body(req, setupSchema)));
