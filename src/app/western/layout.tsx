// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./western.css";

export const metadata: Metadata = {
  title: { default: "西洋占星", template: "%s｜西洋占星排盤" },
  description: "繁體中文的西洋占星本命盤。計算在你的裝置上完成，出生資料不會離開這台裝置。",
};

export default function WesternLayout({ children }: { children: ReactNode }) {
  return <div className="w-root">{children}</div>;
}
