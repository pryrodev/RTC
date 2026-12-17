import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "RTC Border Operations",
    short_name: "RTC",
    description: "Border vehicle operations and fee collection.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f3f6f9",
    theme_color: "#0b6f99",
    icons: [
      { src: "/icons/rtc-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/rtc-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/rtc-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
