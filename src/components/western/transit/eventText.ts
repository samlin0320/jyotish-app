// SPDX-License-Identifier: AGPL-3.0-only
// 把一筆行運事件寫成文字：行事曆的標題與內文。純函式。
// 內文裡的說明是用固定的關鍵字對照表組出來的，不是 AI 解讀。
import { rashiOf } from "@/core/zodiac";
import { formatDateTime } from "@/lib/format";
import type { CalendarEvent } from "@/western/calendar";
import type { EventRow } from "@/western/eventFilters";
import { ASPECT_ZH, POINT_ZH, SIGN_SHORT_ZH, SIGN_ZH } from "@/western/names";
import type { AspectId, PointId } from "@/western/types";
import { MALEFIC_TAG_ZH, houseNoteZh, houseTitleZh, rolesZh } from "./maleficNames";

/** 文字用的星體符號（Unicode） */
export const POINT_SYMBOL: Partial<Record<PointId, string>> = {
  sun: "☉",
  moon: "☽",
  mercury: "☿",
  venus: "♀",
  mars: "♂",
  jupiter: "♃",
  saturn: "♄",
  uranus: "♅",
  neptune: "♆",
  pluto: "♇",
  northNode: "☊",
  southNode: "☋",
  lilith: "⚸",
};

export const ASPECT_SYMBOL: Record<AspectId, string> = {
  conjunction: "☌",
  opposition: "☍",
  trine: "△",
  square: "□",
  sextile: "⚹",
};

const POINT_KEYWORD: Partial<Record<PointId, string>> = {
  sun: "自我、活力、目標",
  moon: "情緒、日常、安全感",
  mercury: "思考、溝通、文件",
  venus: "關係、喜好、金錢",
  mars: "行動、衝突、急躁",
  jupiter: "擴張、機會、過度",
  saturn: "責任、限制、壓力",
  uranus: "突變、意外、求變",
  neptune: "模糊、理想、迷惘",
  pluto: "深層轉變、控制、極端",
  northNode: "方向、際遇",
  southNode: "舊習慣、過去",
  lilith: "被壓抑的一面",
  fortune: "順勢、得利之處",
  asc: "自己與身體",
  mc: "事業與公眾形象",
  dsc: "伴侶與對手",
  ic: "家與根基",
};

const ASPECT_NATURE: Record<AspectId, string> = {
  conjunction: "兩股力量合在一起，作用最直接",
  opposition: "拉扯、對立，常由別人或外在事件帶出來",
  square: "摩擦與壓力，逼人去處理",
  trine: "順暢，容易發揮",
  sextile: "有機會，但要主動去用",
};

const HOUSE_THEME = [
  "自己、身體與外在",
  "金錢與資源",
  "溝通、學習、手足、短途移動",
  "家庭、住所、根基",
  "子女、戀愛、創作",
  "健康、工作與日常勞務",
  "伴侶與合作對象",
  "危機、他人的錢、手術、生死議題",
  "遠行、高等學習、信念",
  "事業、名聲、社會責任",
  "朋友、團體、願望",
  "隱藏的事、休養、住院、內在課題",
];

function named(id: PointId): string {
  return `${POINT_ZH[id]}${POINT_SYMBOL[id] ?? ""}`;
}

/** 進宮事件的動詞：行星逆行跨回前一宮寫「逆行退回」，其餘（含本來就往回走的月交點）寫「進入」 */
export function ingressVerb(e: { backward: boolean; retrograde: boolean; moving: PointId }): string {
  const node = e.moving === "northNode" || e.moving === "southNode";
  return e.backward && e.retrograde && !node ? "逆行退回" : "進入";
}

/**
 * 標題，例如「流年星 金星♀ 獅子 合相 ☌ 本命 火星♂(命主星) 落4宮」；
 * 進宮事件是「流年星 火星♂ 天秤 進入 本命 12宮 因果宮(死亡順序4)」。
 * 凶宮（3、6、8、12）後面帶別名與順序。
 * 出生時間不明時沒有宮位，最後的「落幾宮」省略。
 */
export function eventSummary(e: EventRow): string {
  if (e.kind === "ingress") {
    return ["流年星", named(e.moving), SIGN_SHORT_ZH[rashiOf(e.longitude)], ingressVerb(e), "本命", houseTitleZh(e.house)].join(" ");
  }
  const roles = rolesZh(e.natalRules);
  return [
    "流年星",
    named(e.moving),
    SIGN_SHORT_ZH[rashiOf(e.longitude)],
    ASPECT_ZH[e.type],
    ASPECT_SYMBOL[e.type],
    "本命",
    `${named(e.natal)}${roles ? `(${roles})` : ""}`,
    e.natalHouse === null ? "" : `落${houseTitleZh(e.natalHouse)}`,
  ]
    .filter((part) => part !== "")
    .join(" ");
}

/** 固定對照表組出來的關鍵字說明 */
export function eventKeywords(e: EventRow): string {
  if (e.kind === "ingress") {
    return [
      `流年${POINT_ZH[e.moving]}（${POINT_KEYWORD[e.moving] ?? "—"}）${ingressVerb(e)}本命第 ${e.house} 宮，這一宮的主題是${
        HOUSE_THEME[e.house - 1]
      }。`,
      `在這之前走在第 ${e.fromHouse} 宮（${HOUSE_THEME[e.fromHouse - 1]}）。`,
    ].join("\n");
  }
  const lines = [
    `流年${POINT_ZH[e.moving]}（${POINT_KEYWORD[e.moving] ?? "—"}）與本命${POINT_ZH[e.natal]}（${
      POINT_KEYWORD[e.natal] ?? "—"
    }）成${ASPECT_ZH[e.type]}：${ASPECT_NATURE[e.type]}。`,
  ];
  if (e.natalHouse !== null) {
    lines.push(`本命${POINT_ZH[e.natal]}在第 ${e.natalHouse} 宮，主題是${HOUSE_THEME[e.natalHouse - 1]}。`);
  }
  if (e.movingHouse !== null) {
    lines.push(`流年${POINT_ZH[e.moving]}這時走在第 ${e.movingHouse} 宮（${HOUSE_THEME[e.movingHouse - 1]}）。`);
  }
  return lines.join("\n");
}

/** 凶宮的別名與順序，前面加一個空白；不是凶宮時是空字串 */
function noted(house: number): string {
  const note = houseNoteZh(house);
  return note ? ` ${note}` : "";
}

/** 行事曆內文 */
export function eventDescription(e: EventRow, tzId: string, natalReason: string | undefined): string {
  const lines = [
    `${formatDateTime(e.utc, tzId)}（${tzId}）`,
    `流年${POINT_ZH[e.moving]}在${SIGN_ZH[rashiOf(e.longitude)]}，${e.retrograde ? "逆行" : "順行"}` +
      (e.kind === "ingress"
        ? `，從本命第 ${e.fromHouse} 宮${ingressVerb(e)}第 ${e.house} 宮${noted(e.house)}`
        : e.movingHouse === null
          ? ""
          : `，走在本命第 ${e.movingHouse} 宮${noted(e.movingHouse)}`),
  ];
  if (e.tags.length > 0) lines.push(`標記：${e.tags.map((t) => MALEFIC_TAG_ZH[t]).join("、")}`);
  if (natalReason && e.kind === "aspect") lines.push(`本命${POINT_ZH[e.natal]}是凶星：${natalReason}`);
  lines.push("", "關鍵字說明（固定對照表，不是 AI 解讀）", eventKeywords(e));
  lines.push("", "僅供文化學習與自我探索參考，不是專業建議。");
  return lines.join("\n");
}

/** 一筆事件 → 行事曆事件。prefix 用來區分不同命盤，讓同一份行事曆可以放不只一個人 */
export function toCalendarEvent(
  e: EventRow,
  tzId: string,
  prefix: string,
  natalReason: string | undefined,
): CalendarEvent {
  return {
    uid:
      e.kind === "ingress"
        ? `${prefix}-${e.moving}-ingress-${e.house}-${Math.floor(e.utc / 60_000)}@jyotish-app`
        : `${prefix}-${e.moving}-${e.type}-${e.natal}-${Math.floor(e.utc / 60_000)}@jyotish-app`,
    utc: e.utc,
    summary: eventSummary(e),
    description: eventDescription(e, tzId, natalReason),
  };
}
