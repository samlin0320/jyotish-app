import type { NextConfig } from "next";
import { SITE_HOME, VEDIC_HOST_PATTERN } from "./src/lib/site";

const VEDIC_HOST = [{ type: "host" as const, value: VEDIC_HOST_PATTERN }];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 同一套程式掛在兩個網址上，只有首頁跟著網址走：
  // 印度盤站（主機名稱以 vedic. 開頭）的「/」是印度命盤清單，其餘主機的「/」是主站的西洋命盤清單。
  // 兩邊的其他路徑完全相同，所以從任何一站都能走到另一邊的頁面。
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", has: VEDIC_HOST, destination: SITE_HOME.vedic },
        { source: "/", missing: VEDIC_HOST, destination: SITE_HOME.main },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
