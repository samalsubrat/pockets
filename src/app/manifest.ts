import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Pocket — expense tracker",
    short_name: "Pocket",
    description: "Track every rupee in under 5 seconds. Budgets, insights and investments — works offline.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#f6faf8",
    theme_color: "#059669",
    lang: "en-IN",
    dir: "ltr",
    categories: ["finance", "productivity"],
    prefer_related_applications: false,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Add expense",
        short_name: "Expense",
        description: "Log a new expense",
        url: "/?add=expense",
        icons: [{ src: "/icons/shortcut-expense.png", sizes: "96x96", type: "image/png" }],
      },
      {
        name: "Add income",
        short_name: "Income",
        description: "Log new income",
        url: "/?add=income",
        icons: [{ src: "/icons/shortcut-income.png", sizes: "96x96", type: "image/png" }],
      },
    ],
  };
}
