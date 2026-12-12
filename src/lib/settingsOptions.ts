// SPDX-License-Identifier: AGPL-3.0-only
// 設定頁與各面板共用的選項名稱。
import type { BhavaAnchor, BhavaSystem } from "@/core/bhava";
import type { GrahaId } from "@/core/types";

export const BHAVA_SYSTEM_LABEL: Record<BhavaSystem, string> = {
  equal: "等宮制（每宮 30°）",
  rasi: "一個星座一宮",
  pada: "等宮制（以 Nakshatra pada 中點為準）",
  porphyry: "Porphyry（Sripati）",
  placidus: "Placidus（KP）",
  koch: "Koch",
  regiomontanus: "Regiomontanus",
  campanus: "Campanus",
  axial: "Axial rotation（Meridian）",
  topocentric: "Polich/Page（Topocentric）",
  alcabitus: "Alcabitus",
};

export const BHAVA_ANCHOR_LABEL: Record<BhavaAnchor, string> = {
  middle: "參考點在第一宮中點",
  start: "參考點在第一宮起點",
};

export const BHAVA_REF_OPTIONS: readonly (readonly ["lagna" | GrahaId, string])[] = [
  ["lagna", "上升點"],
  ["sun", "太陽"],
  ["moon", "月亮"],
  ["mars", "火星"],
  ["mercury", "水星"],
  ["jupiter", "木星"],
  ["venus", "金星"],
  ["saturn", "土星"],
  ["rahu", "羅睺（北交點）"],
  ["ketu", "計都（南交點）"],
];
