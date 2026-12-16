// SPDX-License-Identifier: AGPL-3.0-only
// 各分盤區塊裡的「虛星」與「特殊點」兩段：先在本命 D1 算好，再換到指定的分盤。
import { placePoint, specialPointsInVarga, upagrahasInVarga } from "@/core/jyotish/specialChart";
import type { SpecialKey } from "@/core/jyotish/specialPoints";
import type { UpagrahaKey } from "@/core/jyotish/upagraha";
import type { VargaNumber } from "@/core/varga";
import { formatDegree } from "../format";
import { NAKSHATRA_SANSKRIT, NAKSHATRA_ZH, RASHI_ZH } from "../names";
import { row, type ExportSpecial } from "./types";

export const UPAGRAHA_NAME: Record<UpagrahaKey, string> = {
  dhuma: "Dhuma",
  vyatipata: "Vyatipata",
  parivesha: "Parivesha",
  indrachapa: "Indrachapa",
  upaketu: "Upaketu",
  kaala: "Kaala",
  mrityu: "Mrityu",
  arthaPraharaka: "Artha Praharaka",
  yamaGhantaka: "Yama Ghantaka",
  gulika: "Gulika",
  mandi: "Mandi",
};

const FIXED_POINT_NAME: Partial<Record<SpecialKey, string>> = {
  bhavaLagna: "Bhava Lagna",
  horaLagna: "Hora Lagna",
  ghatiLagna: "Ghati Lagna",
  vighatiLagna: "Vighati Lagna",
  pranapada: "Pranapada Lagna",
  sreeLagna: "Sree Lagna",
  induLagna: "Indu Lagna",
  savayavaHoraLagna: "Savayava Hora Lagna",
  savayavaGhatiLagna: "Savayava Ghati Lagna",
  bhriguBindu: "Bhrigu Bindu",
  pranaSphuta: "Prana Sphuta",
  dehaSphuta: "Deha Sphuta",
  mrityuSphuta: "Mrityu Sphuta",
  sookshmaTriSphuta: "Sookshma Tri Sphuta",
  tithiSphuta: "Tithi Sphuta",
  yogaSphuta: "Yoga Sphuta",
  rahuTithiSphuta: "Rahu Tithi Sphuta",
  kshetraSphuta: "Kshetra Sphuta",
  beejaSphuta: "Beeja Sphuta",
  triSphuta: "Tri Sphuta",
  chatusSphuta: "Chatus Sphuta",
  panchaSphuta: "Pancha Sphuta",
  kunda: "Kunda",
  yogi: "Yogi 點",
  avayogi: "Avayogi 點",
};

/** 特殊點的名稱；v1 是 Varnada Lagna，v2 到 v12 是各宮的 Varnada */
export function specialPointName(key: SpecialKey): string {
  const fixed = FIXED_POINT_NAME[key];
  if (fixed) return fixed;
  const house = Number(key.slice(1));
  return house === 1 ? "Varnada Lagna (V1)" : `Varnada V${house}`;
}

const HEADER = ["名稱", "星座", "度數", "宮位", "星宿", "Pada"];

function pointRow(name: string, longitude: number, lagnaRashi: number | null): string {
  const place = placePoint(longitude, lagnaRashi);
  const nakshatra = `${NAKSHATRA_SANSKRIT[place.nakshatra.index]}（${NAKSHATRA_ZH[place.nakshatra.index]}）`;
  return row([name, RASHI_ZH[place.rashi], formatDegree(place.degree), place.house ?? "-", nakshatra, place.nakshatra.pada]);
}

/**
 * 第 n 分盤的虛星與特殊點兩段文字。
 * @param special 沒有算出來（還沒載入、出生時間不明）時傳 null，回傳空陣列
 * @param lagna 本命 D1 上升的恆星黃經；出生時間不明時傳 null
 * @param methodId 這張分盤選用的排法代號
 */
export function pointSections(
  special: ExportSpecial | null | undefined,
  lagna: number | null,
  varga: VargaNumber,
  methodId: string | undefined,
): string[] {
  if (!special) return [];
  const upagrahas = upagrahasInVarga(special.upagrahas.items, lagna, varga, methodId);
  const lines = ["", "虛星 (Upagraha)：", row(HEADER)];
  for (const item of upagrahas.items) lines.push(pointRow(UPAGRAHA_NAME[item.key], item.longitude, upagrahas.lagnaRashi));
  if (special.points && lagna !== null) {
    const view = specialPointsInVarga(special.points.points, lagna, varga, methodId, special.varnadaBasis);
    lines.push("", "特殊點（特殊上升點、Varnada、Sphuta 與其他衍生點）：", row(HEADER));
    for (const point of view.points) lines.push(pointRow(specialPointName(point.key), point.longitude, view.lagnaRashi));
  }
  return lines;
}
