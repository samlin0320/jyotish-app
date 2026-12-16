// SPDX-License-Identifier: AGPL-3.0-only
// 同一套程式掛在兩個網址上：主站（各種盤都在）與印度盤站。
// 只有「首頁要顯示什麼」跟著網址走，其餘路徑兩邊完全相同。
// 這個檔案也被 next.config.ts 引用，所以只放純資料與純函式，不引用其他模組。

export type Site = "main" | "vedic";

/**
 * 印度盤站的主機名稱樣式，給 next.config.ts 的 rewrites 用（會被當成整串比對的正規表示式）。
 * 以 vedic. 開頭的主機都算，後面可以帶連接埠，例如 vedic.example.com、vedic.localhost:3000。
 */
export const VEDIC_HOST_PATTERN = "vedic\\..+";

/** 各站首頁實際顯示的路徑 */
export const SITE_HOME: Record<Site, string> = { main: "/western", vedic: "/vedic" };

/** 由 Host 標頭判斷是哪一站；認不出來的一律當主站 */
export function siteOfHost(host: string | null | undefined): Site {
  if (!host) return "main";
  return new RegExp(`^${VEDIC_HOST_PATTERN}$`, "i").test(host.trim()) ? "vedic" : "main";
}

/** 存好出生資料之後要去的頁面：從西洋盤那邊進來的回西洋本命盤，其餘去印度盤 */
export function chartPathAfterSave(profileId: string, to: string | null): string {
  const id = encodeURIComponent(profileId);
  return to === "western" ? `/western/chart?id=${id}` : `/chart?id=${id}`;
}
