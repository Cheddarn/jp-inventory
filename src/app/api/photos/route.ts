import { AppError } from "@/server/errors";
import { route } from "@/server/http";
import { uploadPhoto } from "@/server/photos";

export const POST = route("any", async ({ req, actor }) => {
  let form: FormData;
  try { form = await req.formData(); } catch { throw new AppError(400, "The photo could not be read."); }
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError(422, "Choose a photo first.");
  return uploadPhoto(actor, file, String(form.get("kind")));
});
