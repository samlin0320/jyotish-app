// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import { MansionClient } from "./mansion-client";
import "./nakshatra.css";

export const metadata: Metadata = {
  title: "星宿關係",
  description: "二十七宿的本命宿、值日宿與兩個人之間的三九關係。計算在你的裝置上完成。",
};

export default function NakshatraPage() {
  return <MansionClient />;
}
