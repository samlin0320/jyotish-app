// SPDX-License-Identifier: AGPL-3.0-only
// 雙圈盤的「外盤」：讓下方的資料分頁可以改看外盤（行運那一刻、返照那一刻、對比的另一個人）。
import { birthZonedToUtc, parseLocalDateTime, utcToLocal } from "@/core/time";
import type { ChartFacts } from "@/core/types";
import type { Profile } from "@/lib/storage";

export interface OuterChart {
  /** 外盤完整的盤（和本命盤同一套設定算出來的） */
  chart: ChartFacts;
  /** 外盤的時間與地點；行運與返照是臨時組出來的，不會存檔 */
  profile: Profile;
  /** 切換鈕上的名稱 */
  label: string;
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** 把某一刻（UTC 毫秒）與地點組成一筆臨時的命盤資料，供資料分頁計算日出、時區等 */
export function momentProfile(utc: number, tzId: string, latitude: number, longitude: number, placeName: string, label: string): Profile {
  const t = utcToLocal(utc, tzId);
  const localDateTime = `${pad(t.year, 4)}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}`;
  // 日光節約時間結束的那一小時，同一個當地時間會出現兩次，換回去預設取前面那一次；
  // 這一刻如果是後面那一次，就標成「不套用日光節約時間」讓它換回正確的時刻
  const wholeSecond = Math.floor(utc / 1000) * 1000;
  const ignoreDst = birthZonedToUtc(parseLocalDateTime(localDateTime), tzId).utc !== wholeSecond;
  return {
    id: `moment:${utc}:${latitude}:${longitude}`,
    label,
    placeName,
    birth: {
      localDateTime,
      timePrecision: "exact",
      tzId,
      latitude,
      longitude,
      ...(ignoreDst ? { ignoreDst: true } : {}),
    },
    createdAt: utc,
    updatedAt: utc,
  };
}
