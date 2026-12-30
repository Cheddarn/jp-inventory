import { z } from "zod";
import { body, route } from "@/server/http";
import { listNotifications, markRead, unreadCount } from "@/server/notifications";

export const GET = route("any", async ({ lang, actor, query }) =>
  query.get("count") ? { unread: await unreadCount(actor.id) } : listNotifications(actor.id, query.get("cursor"), lang));
export const POST = route("any", async ({ req, actor }) => {
  const { id } = await body(req, z.object({ id: z.string().regex(/^\w{1,64}$/).nullable() }));
  await markRead(actor.id, id);
});
