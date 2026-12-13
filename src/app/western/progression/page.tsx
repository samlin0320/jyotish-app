// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressionView } from "./progression-view";

export const metadata: Metadata = { title: "推運盤" };

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <ProgressionView />
    </Suspense>
  );
}
