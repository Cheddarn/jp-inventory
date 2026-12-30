import type { MetadataRoute } from "next";

/** Lets staff add the app to their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Inventaris Jade Physio", lang: "id", short_name: "Jade Physio", start_url: "/dashboard", display: "standalone",
    background_color: "#1b5c3d", theme_color: "#1b5c3d",
    icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })),
  };
}
