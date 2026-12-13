// SPDX-License-Identifier: AGPL-3.0-only
// 地點占星頁面的進入點。實際內容在 lines-view.tsx（要讀網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "../advanced.css";
import { LinesView } from "./lines-view";

export const metadata: Metadata = { title: "地點占星" };

export default function WesternLinesPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <LinesView />
    </Suspense>
  );
}
