// SPDX-License-Identifier: AGPL-3.0-only
// 行運與推運頁面用的中文名稱（繁體中文、台灣用語）。
import type { TransitTechnique } from "@/western/transits";

export const TECHNIQUE_ZH: Record<TransitTechnique, string> = {
  transit: "行運",
  secondary: "二次推運",
  solarArc: "太陽弧",
};

/** 分頁下方的一行說明 */
export const TECHNIQUE_HINT_ZH: Record<TransitTechnique, string> = {
  transit: "外圈是指定時刻天上行星的實際位置，內圈是本命盤。",
  secondary: "一日一年：出生後第 N 天的星曆當成第 N 年的盤，N 取出生到指定時刻的回歸年數。宮位沿用本命宮頭。",
  solarArc: "正向推運：本命每一個點都往前加上同一個太陽弧，太陽弧等於推運太陽減本命太陽。",
};

/** 表格裡外圈那一欄的欄名 */
export const MOVING_LABEL_ZH: Record<TransitTechnique, string> = {
  transit: "行運星體",
  secondary: "推運星體",
  solarArc: "太陽弧星體",
};

/** 速度欄的欄名：推運盤的一天等於一年，所以讀起來是每年幾度 */
export const SPEED_LABEL_ZH: Record<TransitTechnique, string> = {
  transit: "每日速度",
  secondary: "每年速度",
  solarArc: "每年速度",
};
