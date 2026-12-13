// SPDX-License-Identifier: AGPL-3.0-only
// 進階盤種頁面共用的中文名稱。既有的 src/western/names.ts 沒有改動。
import type { EclipseEvent, LunarEclipseType, SolarEclipseType } from "@/western/advanced/eclipses";
import type { AstroLineKind } from "@/western/advanced/astrocartography";
import type { DialContactKind } from "@/western/advanced/dial";
import type { DirectionFrame, DirectionKey, DirectionSense } from "@/western/advanced/primaryDirections";
import type { AgeYearBasis } from "@/western/advanced/harmonic";
import type { RetrogradePhaseKind, RetrogradePlanetId } from "@/western/advanced/retrograde";

export const PHASE_ZH: Record<RetrogradePhaseKind, string> = {
  direct: "順行期",
  preShadow: "逆行前陰影期",
  retrograde: "逆行期",
  postShadow: "順行後陰影期",
};

/** 每一段在做什麼，用一句話說明。這是自己寫的說明，沒有抄任何網站的文案 */
export const PHASE_HINT_ZH: Record<RetrogradePhaseKind, string> = {
  direct: "速度正常，黃經持續前進。",
  preShadow: "行星已經走進這次逆行會重走一遍的那段黃道，還沒開始倒退。",
  retrograde: "從地球看過去黃經在倒退，速度為負。",
  postShadow: "恢復順行，正在把逆行時退掉的那段路重新走完。",
};

export const STATION_ZH = { retrograde: "逆留", direct: "順留" } as const;

/** 逆行頁用得到的行星中文名。與 src/western/names.ts 的 POINT_ZH 一致 */
export const RETROGRADE_PLANET_ZH: Record<RetrogradePlanetId, string> = {
  mercury: "水星",
  venus: "金星",
  mars: "火星",
  jupiter: "木星",
  saturn: "土星",
  uranus: "天王星",
  neptune: "海王星",
  pluto: "冥王星",
};

/** 食別的中文名 */
export const SOLAR_TYPE_ZH: Record<SolarEclipseType, string> = {
  total: "日全食",
  annular: "日環食",
  hybrid: "全環食",
  partial: "日偏食",
};

export const LUNAR_TYPE_ZH: Record<LunarEclipseType, string> = {
  total: "月全食",
  partial: "月偏食",
  penumbral: "半影月食",
};

/** 一筆食的中文名稱 */
export function eclipseTypeName(event: EclipseEvent): string {
  return event.kind === "solar" ? SOLAR_TYPE_ZH[event.type] : LUNAR_TYPE_ZH[event.type];
}

/** 年紀泛音的兩種年齡算法 */
export const AGE_BASIS_ZH: Record<AgeYearBasis, string> = {
  anniversary: "以生日為界（只看日期）",
  exact: "精確年齡（儒略年）",
};

/** 每一種算法要讓使用者知道的限制 */
export const AGE_BASIS_NOTE: Record<AgeYearBasis, string> = {
  anniversary:
    "滿幾次生日就是幾歲，再加上距上次生日的整日數 ÷ 這個生日年的日數。這一條是由參考來源的畫面歸納出來的，" +
    "同一天不同時刻會得到同一個倍數。無法確認的是分母究竟是該生日年的實際日數（閏年區間 366 日）還是固定 365 日，" +
    "手上的樣本剛好是 365 日的年份，分辨不出來。",
  exact: "用實際經過的時間除以儒略年（365.25 日），會隨時刻改變。這是教科書式的年齡，不是參考來源採用的算法。",
};

/** 90 度盤上兩種接觸 */
export const CONTACT_KIND_ZH: Record<DialContactKind, string> = {
  direct: "直接接觸",
  indirect45: "45° 間接接觸",
};

/** 地點占星的四種線 */
export const LINE_KIND_ZH: Record<AstroLineKind, string> = {
  mc: "天頂線",
  ic: "天底線",
  asc: "上升線",
  dsc: "下降線",
};

/** 主限推運的鑰匙、方向與相位框架 */
export const DIRECTION_KEY_ZH: Record<DirectionKey, string> = {
  naibod: "奈波德鑰匙（0°59′08″ 一年）",
  ptolemy: "托勒密鑰匙（1° 一年）",
};

export const DIRECTION_SENSE_ZH: Record<DirectionSense, string> = {
  direct: "順推",
  converse: "逆推",
};

export const DIRECTION_FRAME_ZH: Record<DirectionFrame, string> = {
  mundane: "本位合相（M）",
  zodiacal: "黃道相位（Z）",
};
