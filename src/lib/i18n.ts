import { ID } from "./i18n-id";

/**
 * English text is the key; src/lib/i18n-id.ts holds the Indonesian for each one.
 * Text made on the server and kept (notifications, activity logs) is stored with m(),
 * which keeps its values apart from its wording, so each reader sees their own language.
 */
export type Lang = "id" | "en";
export const LANG_COOKIE = "lang";
export const toLang = (value: string | undefined | null): Lang => (value === "en" ? "en" : "id");
export const localeOf = (l: Lang) => (l === "id" ? "id-ID" : "en-GB");

type Value = string | number | { q: number; u: string } | { t: string };
export type Params = Record<string, Value>;
const MARK = "\u0001";

export const m = (key: string, params: Params) => key + MARK + JSON.stringify(params);

const numberIn = (l: Lang, n: number) => n.toLocaleString(l === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 2 });
/** "1 box", "12 boxes", "12 kotak" */
export function amountIn(l: Lang, n: number, unit: string) {
  if (l === "id") return `${numberIn(l, n)} ${translate(l, unit).toLowerCase()}`;
  const u = unit.toLowerCase();
  return `${numberIn(l, n)} ${n === 1 ? (u === "boxes" ? "box" : u.replace(/s$/, "")) : u}`;
}
export function translate(l: Lang, text: string, params?: Params): string {
  const [key, packed] = text.split(MARK);
  const values: Params | undefined = packed ? JSON.parse(packed) : params;
  const template = (l === "id" && Object.hasOwn(ID, key) ? ID[key] : key);
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name) => {
    const v = values[name];
    if (v === undefined) return whole;
    if (typeof v === "number") return numberIn(l, v);
    if (typeof v === "string") return v;
    return "q" in v ? amountIn(l, v.q, v.u) : translate(l, v.t);
  });
}

/** The browser's language for this visit. Changing it reloads the page, so it never changes underneath a screen. */
const current: Lang = typeof document === "undefined" ? "id" : toLang(/(?:^|; )lang=(\w+)/.exec(document.cookie)?.[1]);
export const lang = () => current;
export const t = (text: string, params?: Params) => translate(current, text, params);
export function switchLang(l: Lang) {
  document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=${365 * 24 * 60 * 60}; samesite=lax`;
  window.location.reload();
}
