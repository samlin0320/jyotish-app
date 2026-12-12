// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { WesternReturnView } from "./return-view";

export const metadata: Metadata = { title: "返照盤" };

export default function WesternReturnPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <WesternReturnView />
    </Suspense>
  );
}
