// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { WesternHome } from "./western-home";

export const metadata: Metadata = { title: "西洋占星命盤" };

export default function WesternPage() {
  return <WesternHome />;
}
