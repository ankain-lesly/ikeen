import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@repo/types", "@repo/utils"],
  async redirects() {
    return [
      {
        source: "/dashboard/api-keys",
        destination: "/dashboard/keys",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
