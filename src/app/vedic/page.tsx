// SPDX-License-Identifier: AGPL-3.0-only
// 印度占星的命盤清單，固定在 /vedic。
// 首頁「/」顯示哪一邊跟著網址走（見 next.config.ts 的 rewrites 與 src/lib/site.ts）：
// 印度盤站的首頁就是這一頁，主站的首頁是西洋命盤清單。
import type { Metadata } from "next";
import { HomeClient } from "../home-client";

export const metadata: Metadata = { title: "印度占星命盤" };

export default function VedicHomePage() {
  return <HomeClient />;
}
