import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.BASE_URL;

  return [
    "",
    "/login",
    "/register",
    "/new-event",
    "/version-history",
    "/legal/terms",
    "/legal/privacy",
  ].map((path) => ({ url: `${baseUrl}${path}` }));
}
