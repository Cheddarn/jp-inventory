import { demoLoaded, loadDemo, removeDemo } from "@/server/demo";
import { route } from "@/server/http";

export const maxDuration = 60;
export const GET = route(["admin"], async () => ({ loaded: await demoLoaded() }));
export const POST = route(["admin"], ({ actor, lang }) => loadDemo(actor, lang));
export const DELETE = route(["admin"], () => removeDemo());
