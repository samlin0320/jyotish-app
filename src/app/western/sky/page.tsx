// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { SkyView } from "./sky-view";

export const metadata: Metadata = { title: "天象盤" };

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <SkyView />
    </Suspense>
  );
}
