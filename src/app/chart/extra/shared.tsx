// SPDX-License-Identifier: AGPL-3.0-only
// 命盤頁「資料分頁」共用的型別與小元件。
// 每個分頁各自一個檔案（同資料夾的 *-panel.tsx），由 chart-view.tsx 引入；
// 新增或修改某個分頁時只動那個分頁自己的檔案，不要改這個檔案與 chart-view.tsx。
"use client";

import type { ChartFacts, GrahaId, NodeType } from "@/core/types";
import {
  GRAHA_ABBR,
  GRAHA_GLYPH_ZH,
  GRAHA_SYMBOL,
  GRAHA_TABLE_ZH,
  NAKSHATRA_SANSKRIT,
  NAKSHATRA_ZH,
  RASHI_EN,
  RASHI_SHORT_ZH,
} from "@/lib/names";
import { chartDegree } from "@/lib/chartItems";
import { formatDegree } from "@/lib/format";
import { usePrefs, type Profile, type TermDisplay } from "@/lib/storage";

export interface ExtraPanelProps {
  /** 已算好的本命盤（恆星黃道、Lahiri、整宮制） */
  chart: ChartFacts;
  /** 出生資料：profile.birth 有當地時間、時區、經緯度 */
  profile: Profile;
  /** 使用者設定的交點種類 */
  node: NodeType;
}

/** 還沒有內容的分頁 */
export function NotReady({ name }: { name: string }) {
  return (
    <p className="notice" role="note">
      「{name}」這一項還沒有做，目前只是先把位置排出來。
    </p>
  );
}

/** 目前的標示方式：abbr（Su、Vir、Pushya）、glyph（占星符號＋中文）、zh（中文） */
export function useTerm(): TermDisplay {
  return usePrefs()?.termDisplay ?? "abbr";
}

/** 行星在表格與盤面上的短標記 */
export function grahaMark(id: GrahaId, term: TermDisplay): string {
  return term === "glyph" ? GRAHA_SYMBOL[id] : term === "zh" ? GRAHA_GLYPH_ZH[id] : GRAHA_ABBR[id];
}

/** 星座的短名稱：Vir／處女 */
export function signShort(rashi: number, term: TermDisplay): string {
  return term === "abbr" ? RASHI_EN[rashi].slice(0, 3) : RASHI_SHORT_ZH[rashi];
}

/** 「Vir 7°11′」或「處女 07°11′」 */
export function signDegree(rashi: number, degree: number, term: TermDisplay): string {
  return `${signShort(rashi, term)} ${term === "abbr" ? chartDegree(degree) : formatDegree(degree)}`;
}

/** 月宿名稱：Pushya／鬼宿 */
export function nakshatraName(index: number, term: TermDisplay): string {
  return term === "abbr" ? NAKSHATRA_SANSKRIT[index] : NAKSHATRA_ZH[index];
}

/** 彩色的行星標記。withName 為 true 時，符號或中文模式會在後面接上完整名稱 */
export function Glyph({ id, withName = false }: { id: GrahaId; withName?: boolean }) {
  const term = useTerm();
  return (
    <>
      <span className={`glyph g-${id}${term === "glyph" ? " symbol" : ""}`} title={GRAHA_TABLE_ZH[id]}>
        {grahaMark(id, term)}
      </span>
      {withName && term !== "abbr" ? `${GRAHA_TABLE_ZH[id]}(${GRAHA_ABBR[id]})` : null}
    </>
  );
}
