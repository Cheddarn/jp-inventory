/** Collects every piece of English text the app can show, so a test can check that each one has an Indonesian version. */
import { readdirSync, readFileSync } from "node:fs";

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
const S = String.raw`"((?:[^"\\]|\\.)*)"`;
export function collectKeys() {
  const keys = new Set();
  const take = (src, re) => { for (const x of src.matchAll(re)) for (const v of x.slice(1)) if (v && /[A-Za-z]{2}/.test(v)) keys.add(JSON.parse(`"${v}"`)); };
  for (const f of walk("src")) {
    if (/i18n|demo-art|server\/demo/.test(f)) continue;
    const src = readFileSync(f, "utf8");
    take(src, new RegExp(String.raw`\b(?:t|m)\(\s*${S}`, "g"));
    take(src, new RegExp(String.raw`\btranslate\([^"()]*(?:\([^)]*\))?[^"()]*,\s*${S}`, "g"));
    take(src, new RegExp(String.raw`\b(?:t|m)\([^"()]*\?\s*${S}\s*:\s*${S}`, "g"));
    take(src, new RegExp(String.raw`\bt\([^"()]*(?:\([^()]*(?:\([^()]*\))*[^()]*\))*[^"()]*\?\?\s*${S}`, "g"));
    if (f.includes("/server/")) {
      take(src, new RegExp(String.raw`AppError\(\d+,\s*${S}`, "g"));
      take(src, new RegExp(String.raw`(?:forbidden|notFound)\(\s*${S}`, "g"));
      take(src, new RegExp(String.raw`invalid\(\s*"[^"]*",\s*(?:[^",]*\?\s*)?${S}(?:\s*:\s*${S})?`, "g"));
      take(src, new RegExp(String.raw`addLog\([^;]*?,\s*${S}\);`, "g"));
      take(src, new RegExp(String.raw`(?:label|title|unit): (?:q\.type === "\w+" \? )?${S}(?: : ${S})?`, "g"));
      take(src, new RegExp(String.raw`problem: [^"]*${S}`, "g"));
      take(src, new RegExp(String.raw`(?:PENDING|APPROVED|REJECTED|SENDING|RECEIVED|STOCKED): ${S}`, "g"));
      take(src, new RegExp(String.raw`(?:title|body): ${S}`, "g"));
      take(src, new RegExp(String.raw`(?:^|\s)[?:] ${S}[,\s]`, "gm"));
    }
    if (/lib\/schemas/.test(f)) { take(src, new RegExp(String.raw`(?:min|max|regex|refine|email|error:)[^"\n]*?${S}`, "g")); take(src, new RegExp(String.raw`,\s*${S}\)`, "g")); take(src, new RegExp(String.raw`required\(${S}`, "g")); take(src, new RegExp(String.raw`error: ${S}`, "g")); }
    if (/lib\/types/.test(f)) take(src, new RegExp(String.raw`(?:\w+|"[\w-]+"): ${S},`, "g"));
    if (/lib\/nav/.test(f)) take(src, new RegExp(String.raw`(?:label|short|group): ${S}`, "g"));
  }
  for (const u of ["Pieces", "Boxes", "Bottles", "Packs", "Rolls", "Liters", "Kilograms", "Sets", "Physiotherapy", "Cleaning Service", "Treatment supplies", "Exercise equipment", "Cleaning products", "Consumables"]) keys.add(u);
  return [...keys].filter((k) => !/^[a-z]+(\.[a-z]+)?$|^[A-Z_]+$|^\/|^photos\/|^#|_$|^[a-z]+Key$|^image\/|^\.|^1px|^Asia\/|^newQuantity$/.test(k)).sort();
}
