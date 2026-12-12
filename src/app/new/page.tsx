// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { BirthForm } from "./birth-form";

export const metadata: Metadata = { title: "出生資料" };

export default function NewChartPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <BirthForm />
    </Suspense>
  );
}
