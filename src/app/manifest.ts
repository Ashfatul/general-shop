import type { MetadataRoute } from "next";
import { appName } from "@/config/app";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: appName,
    short_name: appName,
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
