// SPDX-License-Identifier: AGPL-3.0-only
// 古典推運頁面的進入點（主限推運、繞行、希臘十年）。實際內容在 directions-view.tsx（要讀網址參數與本機命盤）。
import type { Metadata } from "next";
import { Suspense } from "react";
import "../advanced.css";
import { DirectionsView } from "./directions-view";

export const metadata: Metadata = { title: "古典推運" };

export default function WesternDirectionsPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <DirectionsView />
    </Suspense>
  );
}
