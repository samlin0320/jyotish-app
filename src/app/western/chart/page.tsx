// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { WesternChartView } from "./chart-view";

export const metadata: Metadata = { title: "本命盤" };

export default function WesternChartPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <WesternChartView />
    </Suspense>
  );
}
