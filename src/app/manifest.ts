import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "General Shop",
    short_name: "General Shop",
    description: "Shop operations for independent retailers in Bangladesh.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f8f6",
    theme_color: "#f7f8f6",
    lang: "en",
    icons: [
      {
        src: "/icons/shop-mark.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
