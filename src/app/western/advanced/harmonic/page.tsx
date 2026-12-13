// SPDX-License-Identifier: AGPL-3.0-only
// 泛音盤頁面的進入點。實際內容在 harmonic-view.tsx（要讀網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "../advanced.css";
import { HarmonicView } from "./harmonic-view";

export const metadata: Metadata = { title: "泛音盤" };

export default function WesternHarmonicPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <HarmonicView />
    </Suspense>
  );
}
