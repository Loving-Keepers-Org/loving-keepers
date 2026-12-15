import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Loving Keepers",
    short_name: "Loving Keepers",
    description: "Trusted caregivers for your family",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#F7FAF9",
    theme_color: "#2D7F83",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
