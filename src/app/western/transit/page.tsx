// SPDX-License-Identifier: AGPL-3.0-only
// 行運與推運頁面的進入點。實際內容在 transit-view.tsx（需要讀取網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "./transit.css";
import { TransitView } from "./transit-view";

export const metadata: Metadata = { title: "行運與推運" };

export default function WesternTransitPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <TransitView />
    </Suspense>
  );
}
