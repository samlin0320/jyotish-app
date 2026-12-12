// SPDX-License-Identifier: AGPL-3.0-only
// 西洋占星介面用的名稱對照（繁體中文、台灣用語）與度數格式。
import type {
  AspectId,
  AspectPhase,
  EssentialDignity,
  HouseSystemId,
  PointId,
  WesternWarningCode,
} from "./types";

export const SIGN_ZH = [
  "牡羊座",
  "金牛座",
  "雙子座",
  "巨蟹座",
  "獅子座",
  "處女座",
  "天秤座",
  "天蠍座",
  "射手座",
  "摩羯座",
  "水瓶座",
  "雙魚座",
];

export const SIGN_SHORT_ZH = ["牡羊", "金牛", "雙子", "巨蟹", "獅子", "處女", "天秤", "天蠍", "射手", "摩羯", "水瓶", "雙魚"];

export const ELEMENT_ZH = ["火象", "土象", "風象", "水象"];

export const POINT_ZH: Record<PointId, string> = {
  sun: "太陽",
  moon: "月亮",
  mercury: "水星",
  venus: "金星",
  mars: "火星",
  jupiter: "木星",
  saturn: "土星",
  uranus: "天王星",
  neptune: "海王星",
  pluto: "冥王星",
  northNode: "北交點",
  southNode: "南交點",
  lilith: "莉莉絲",
  fortune: "福點",
  asc: "上升",
  mc: "天頂",
  dsc: "下降",
  ic: "天底",
};

export const ASPECT_ZH: Record<AspectId, string> = {
  conjunction: "合相",
  opposition: "對分相",
  trine: "三分相",
  square: "四分相",
  sextile: "六分相",
};

/** 口語的單字稱呼 */
export const ASPECT_SHORT_ZH: Record<AspectId, string> = {
  conjunction: "合",
  opposition: "沖",
  trine: "拱",
  square: "刑",
  sextile: "六合",
};

export const ASPECT_ANGLE: Record<AspectId, number> = {
  conjunction: 0,
  opposition: 180,
  trine: 120,
  square: 90,
  sextile: 60,
};

export const PHASE_ZH: Record<AspectPhase, string> = { applying: "入相", separating: "出相", exact: "正相位" };

export const DIGNITY_WESTERN_ZH: Record<Exclude<EssentialDignity, null>, string> = {
  domicile: "入廟",
  exaltation: "入旺",
  detriment: "落陷",
  fall: "入弱",
};

export const HOUSE_SYSTEM_ZH: Record<HouseSystemId, string> = {
  placidus: "Placidus（普拉西度）",
  koch: "Koch（科赫）",
  regiomontanus: "Regiomontanus（芮氏）",
  campanus: "Campanus（坎式）",
  porphyry: "Porphyry（波菲利）",
  alcabitius: "Alcabitius（阿卡比特）",
  equal: "等宮制",
  wholeSign: "整宮制",
};

export const HOUSE_SYSTEM_SHORT: Record<HouseSystemId, string> = {
  placidus: "Placidus",
  koch: "Koch",
  regiomontanus: "Regiomontanus",
  campanus: "Campanus",
  porphyry: "Porphyry",
  alcabitius: "Alcabitius",
  equal: "等宮制",
  wholeSign: "整宮制",
};

export const WESTERN_WARNING_ZH: Record<WesternWarningCode, string> = {
  time_unknown: "出生時間不明：以當地正午計算行星位置，不顯示宮位、上升、天頂與福點。月亮一天移動約 13 度，位置與相位可能有出入。",
  time_approximate: "出生時間是大約值：上升、天頂與宮位每 4 分鐘約移動 1 度，宮頭附近的行星可能落在相鄰的宮位。",
  local_time_ambiguous: "這個當地時間在日光節約時間結束時出現了兩次，這裡採用較早的那一次。",
  local_time_nonexistent: "這個當地時間因為日光節約時間開始而不存在，這裡以切換前的時差換算。",
  dst_ignored: "時區資料顯示出生當時實施日光節約時間（夏令時間），這張盤依出生資料的設定沒有套用，輸入的時間以標準時間換算。",
  house_system_fallback:
    "出生地的緯度在極圈以內，原本設定的宮位制在這裡算不出來，這張盤改用 Porphyry 宮位制。也可以在排盤設定中改用整宮制或等宮制。",
  sunrise_unavailable: "這個地點當天沒有日出或日落（永晝或永夜），無法計算日主星與時主星。",
};

/** 12.5 → 12°30′（無條件捨去到分，避免把 29°59′59″ 進位成下一個星座） */
export function formatArc(degree: number): string {
  const totalMinutes = Math.floor(Math.abs(degree) * 60 + 1e-9);
  const d = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  // 捨去後是 0°00′ 時不加負號
  return `${degree < 0 && totalMinutes > 0 ? "−" : ""}${d}°${String(m).padStart(2, "0")}′`;
}

/** 黃經 → 「牡羊座 13°51′」 */
export function formatZodiac(longitude: number): string {
  const lon = ((longitude % 360) + 360) % 360;
  const sign = Math.floor(lon / 30) % 12;
  return `${SIGN_ZH[sign]} ${formatArc(lon - sign * 30)}`;
}
