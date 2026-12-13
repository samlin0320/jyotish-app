// SPDX-License-Identifier: AGPL-3.0-only
// 地平占星頁面的進入點。實際內容在 local-space-view.tsx（要讀網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "../advanced.css";
import { LocalSpaceView } from "./local-space-view";

export const metadata: Metadata = { title: "地平占星" };

export default function WesternLocalSpacePage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <LocalSpaceView />
    </Suspense>
  );
}
