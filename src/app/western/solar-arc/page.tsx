// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { SolarArcView } from "./solar-arc-view";

export const metadata: Metadata = { title: "日弧盤" };

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <SolarArcView />
    </Suspense>
  );
}
