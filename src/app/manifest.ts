import type { MetadataRoute } from "next";

/** Lets staff add the app to their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Clinic Inventory", short_name: "Inventory", start_url: "/dashboard", display: "standalone",
    background_color: "#f4f6f9", theme_color: "#ffffff",
    icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })),
  };
}
