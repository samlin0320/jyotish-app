// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartView } from "./chart-view";

export const metadata: Metadata = { title: "命盤" };

export default function ChartPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <ChartView />
    </Suspense>
  );
}
