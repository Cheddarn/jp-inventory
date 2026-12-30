import { route } from "@/server/http";
import { discardUpload, readPhoto } from "@/server/photos";

export const GET = route("any", async ({ actor, params, query }) => {
  const data = await readPhoto(actor, params.id, query.get("size") === "full" ? "full" : "thumb");
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=604800, immutable" },
  });
});
export const DELETE = route("any", ({ actor, params }) => discardUpload(actor, params.id));
