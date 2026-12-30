import { route } from "@/server/http";
import { send } from "@/server/push";

export const POST = route("any", async ({ actor }) => ({
  delivered: await send([{ userId: actor.id, title: "Notifications are working", body: "You'll hear about requests, deliveries and low stock here.", link: "/notifications" }]),
}));
