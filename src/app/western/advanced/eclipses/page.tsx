// SPDX-License-Identifier: AGPL-3.0-only
// 日月食頁面的進入點。實際內容在 eclipses-view.tsx（要讀網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "../advanced.css";
import { EclipsesView } from "./eclipses-view";

export const metadata: Metadata = { title: "日月食" };

export default function WesternEclipsesPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <EclipsesView />
    </Suspense>
  );
}
