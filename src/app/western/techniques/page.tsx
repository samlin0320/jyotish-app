// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { Suspense } from "react";
import { TechniquesView } from "./techniques-view";
import "./techniques.css";

export const metadata: Metadata = { title: "古典技法與特殊點" };

export default function WesternTechniquesPage() {
  return (
    <Suspense fallback={<p className="muted">讀取中…</p>}>
      <TechniquesView />
    </Suspense>
  );
}
