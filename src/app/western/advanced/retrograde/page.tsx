// SPDX-License-Identifier: AGPL-3.0-only
// 行星逆行頁面的進入點。實際內容在 retrograde-view.tsx（要讀網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "../advanced.css";
import { RetrogradeView } from "./retrograde-view";

export const metadata: Metadata = { title: "行星逆行" };

export default function WesternRetrogradePage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <RetrogradeView />
    </Suspense>
  );
}
