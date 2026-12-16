// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ThemeSync } from "@/components/ThemeSync";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Jyotish 排盤", template: "%s｜Jyotish 排盤" },
  description: "繁體中文的印度占星（Jyotish）排盤工具。計算在你的裝置上完成，出生資料不會離開這台裝置。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant-TW">
      <body>
        <header className="site-header">
          <nav aria-label="主要導覽">
            <Link href="/" className="brand">
              Jyotish 排盤
            </Link>
            <Link href="/vedic">印度占星</Link>
            <Link href="/western">西洋占星</Link>
            <Link href="/nakshatra">星宿關係</Link>
            <Link href="/glossary">術語表</Link>
            <Link href="/settings">設定</Link>
            <Link href="/about">關於</Link>
          </nav>
        </header>
        <ThemeSync />
        <main>{children}</main>
        <footer className="site-footer">
          <div>
            <span>內容依傳統印度占星規則產生，僅供文化學習與自我探索參考，不是專業建議。</span>
            <Link href="/about#disclaimer">免責聲明</Link>
            <Link href="/about#privacy">隱私</Link>
            <Link href="/about#source">原始碼與授權</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
