import "server-only";

/** Simple drawings for the demo products, so no stock photos are needed. */
const G = "#1b5c3d", M = "#a9dcb4", O = "#d9a441", W = "#ffffff", B = "#7fb7d6", R = "#e58a78", D = "#2f4a3c";
const r = (x: number, y: number, w: number, h: number, f: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`;
const c = (x: number, y: number, n: number, f: string) => `<circle cx="${x}" cy="${y}" r="${n}" fill="${f}"/>`;
const ring = (x: number, y: number, n: number, f: string, w: number) => `<circle cx="${x}" cy="${y}" r="${n}" fill="none" stroke="${f}" stroke-width="${w}"/>`;
const ART: Record<string, string> = {
  gel: r(150, 120, 100, 200, B, 22) + r(178, 80, 44, 44, D, 8) + r(164, 180, 72, 80, W, 8) + c(200, 220, 18, B),
  tape: c(200, 200, 100, O) + c(200, 200, 46, W) + ring(200, 200, 73, "#c48f2c", 5) + r(200, 262, 110, 38, O, 4),
  bands: ring(165, 185, 66, R, 22) + ring(235, 185, 66, M, 22) + ring(200, 245, 66, G, 22),
  mat: r(80, 230, 240, 44, G, 22) + c(102, 252, 22, M) + c(102, 252, 10, G) + r(130, 170, 190, 52, M, 26) + c(156, 196, 26, G) + c(156, 196, 12, M),
  roller: r(95, 150, 210, 104, G, 40) + c(290, 202, 52, M) + c(290, 202, 22, W) + r(120, 176, 120, 8, M, 4) + r(120, 200, 120, 8, M, 4) + r(120, 224, 120, 8, M, 4),
  pads: r(95, 95, 95, 95, B, 22) + r(210, 95, 95, 95, B, 22) + r(95, 210, 95, 95, B, 22) + r(210, 210, 95, 95, B, 22) + [142, 257].flatMap((x) => [142, 257].map((y) => c(x, y, 13, W))).join(""),
  towels: r(90, 235, 220, 46, W, 18) + r(90, 182, 220, 46, M, 18) + r(90, 129, 220, 46, W, 18) + r(90, 129, 220, 152, "none") + r(255, 235, 14, 46, G) + r(255, 182, 14, 46, G) + r(255, 129, 14, 46, G),
  ball: c(200, 205, 105, R) + `<path d="M110 165c60-40 120-40 180 0M100 215c65 45 135 45 200 0" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`,
  box: r(95, 140, 210, 150, G, 14) + r(95, 140, 210, 44, M, 14) + r(180, 205, 40, 62, W, 4) + r(169, 216, 62, 40, W, 4),
  ice: r(100, 120, 200, 160, B, 40) + r(118, 138, 164, 124, "#a5cee4", 30) + `<path d="M200 155v90M161 178l78 44M239 178l-78 44" stroke="#fff" stroke-width="11" stroke-linecap="round"/>`,
  spray: r(150, 175, 100, 140, M, 20) + r(178, 130, 44, 50, D, 6) + r(138, 100, 96, 36, D, 10) + r(120, 112, 26, 12, D, 4) + r(164, 215, 72, 62, W, 8),
  soap: r(140, 170, 120, 140, O, 26) + r(190, 115, 20, 58, D, 4) + r(150, 100, 66, 22, D, 10) + r(162, 212, 76, 60, W, 8),
  floor: r(135, 130, 130, 180, B, 24) + r(170, 88, 60, 46, G, 10) + r(155, 185, 90, 80, W, 8) + `<path d="M200 200c22 28 22 48 0 52c-22-4-22-24 0-52z" fill="${B}"/>`,
  bag: `<path d="M130 160h140l24 130a24 24 0 0 1-24 26H130a24 24 0 0 1-24-26z" fill="${D}"/><path d="M165 160c-24-50-14-62 35-34c49-28 59-16 35 34z" fill="${D}"/>` + r(150, 152, 100, 16, O, 8),
  gloves: r(95, 190, 210, 110, G, 14) + `<path d="M160 192v-66a14 14 0 0 1 28 0v-22a14 14 0 0 1 28 0v26a14 14 0 0 1 28 0v62z" fill="${B}"/>` + r(165, 225, 70, 40, W, 8),
  mop: r(192, 70, 16, 180, O, 6) + r(150, 238, 100, 24, D, 8) + [150, 172, 194, 216, 238].map((x) => r(x - 6, 256, 20, 62, W, 9)).join(""),
};
export const artFor = (key: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 400 400"><rect width="400" height="400" fill="#dcebdf"/><ellipse cx="200" cy="322" rx="120" ry="12" fill="#c5dbcb"/>${ART[key]}</svg>`);
