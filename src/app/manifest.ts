import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "iffyverse",
    short_name: "iffyverse",
    description: "Your community, AI creative studio, marketplace and workspace in one app.",
    start_url: "/feed",
    display: "standalone",
    background_color: "#08081a",
    theme_color: "#08081a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
