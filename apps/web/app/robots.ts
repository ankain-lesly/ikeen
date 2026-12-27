import { xenv } from "@/lib/env.client";
import type { MetadataRoute } from "next";

const baseUrl = xenv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/download", "/mcp", "/privacy", "/delete-account"],
        disallow: ["/app/", "/api/", "/dashboard/", "/s/", "/share/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
