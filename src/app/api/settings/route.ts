import { affects } from "@/server/realtime";
import { settingsSchema } from "@/lib/schemas";
import { saveSettings } from "@/server/departments";
import { body, route } from "@/server/http";

export const PUT = route(["admin"], async ({ req, actor }) => {
  affects("everyone");
  return saveSettings(actor, await body(req, settingsSchema));
});
