import type { MetadataRoute } from "next";

/** Lets staff add the app to their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Inventaris Jade Physio", lang: "id", short_name: "Jade Physio", start_url: "/dashboard", display: "standalone",
    background_color: "#1b5c3d", theme_color: "#1b5c3d",
    icons: [192, 512].flatMap((n) => [
      { src: `/jp-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "any" as const },
      // Android crops this one to a circle or squircle, so the letters sit further in.
      { src: `/jp-maskable-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "maskable" as const },
    ]),
  };
}
