// SPDX-License-Identifier: AGPL-3.0-only
// 90 度盤頁面的進入點。實際內容在 dial-view.tsx（要讀網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "../advanced.css";
import { DialView } from "./dial-view";

export const metadata: Metadata = { title: "90 度盤" };

export default function WesternDialPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <DialView />
    </Suspense>
  );
}
