// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { SynastryView } from "./synastry-view";
import "./synastry.css";

export const metadata: Metadata = { title: "合盤" };

export default function WesternSynastryPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <SynastryView />
    </Suspense>
  );
}
