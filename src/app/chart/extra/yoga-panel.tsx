// SPDX-License-Identifier: AGPL-3.0-only
// 「瑜伽」分頁：規則清單，可以依成立與否、分類、星體、出處篩選，也可以搜尋。
// 規則在 @/core/yoga；這裡只負責篩選與顯示。分盤（D2 以上）用分盤裡的星座與宮位重新判定。
"use client";

import { useMemo, useState } from "react";
import type { ChartFacts, YogaResult } from "@/core/types";
import type { VargaNumber } from "@/core/varga";
import { COMBUSTION_RULES, YOGA_CATEGORIES, YOGA_META, YOGA_RULE_COUNT, YOGA_SOURCES, type CombustionRule } from "@/core/yoga";
import { GRAHA_ZH } from "@/lib/names";
import { usePrefs } from "@/lib/storage";
import { YOGA_TEXT, reasonText } from "@/lib/yogaText";
import {
  COMBUSTION_RULE_LABEL,
  DEFAULT_YOGA_FILTER,
  YOGA_CATEGORY_LABEL,
  YOGA_FILTER_GRAHAS,
  YOGA_SOURCE_LABEL,
  YOGA_SOURCE_NOTE,
  YOGA_STATUS_LABEL,
  filterYogas,
  involvedText,
  yogasOf,
  type YogaFilter,
  type YogaStatusFilter,
} from "@/lib/yogaView";

export interface YogaPanelProps {
  chart: ChartFacts;
  /** 目前看的是第幾分盤；沒傳就是本命 D1 */
  varga?: VargaNumber;
}

const STATUSES: YogaStatusFilter[] = ["matched", "unmatched", "all"];

function ReasonList({ title, reasons }: { title: string; reasons: YogaResult["because"] }) {
  if (reasons.length === 0) return null;
  return (
    <>
      <p className="small" style={{ marginBlockEnd: 0 }}>
        <strong>{title}</strong>
      </p>
      <ul className="small">
        {reasons.map((r, i) => (
          <li key={i}>{reasonText(r)}</li>
        ))}
      </ul>
    </>
  );
}

function YogaRow({ yoga, open }: { yoga: YogaResult; open: boolean }) {
  const text = YOGA_TEXT[yoga.rule];
  const info = YOGA_META[yoga.rule];
  const involved = involvedText(yoga);
  return (
    <details className="yoga-item" open={open}>
      <summary>
        {text?.name ?? yoga.rule} {text ? <span className="tag">{text.group}</span> : null}{" "}
        <span className={yoga.matched ? "tag" : "muted small"}>{yoga.matched ? "成立" : "未成立"}</span>
      </summary>
      {text ? (
        <p className="small" style={{ marginBlockStart: "0.4rem" }}>
          <strong>成立條件：</strong>
          {text.condition}
        </p>
      ) : null}
      <ReasonList title="這張盤的依據：" reasons={yoga.because} />
      <ReasonList title="需要留意：" reasons={yoga.notes} />
      {involved ? (
        <p className="small">
          <strong>檢查的星體：</strong>
          {involved}
        </p>
      ) : null}
      {text ? <p className="small muted">{text.meaning}</p> : null}
      {info ? (
        <p className="small muted" style={{ marginBlockEnd: 0 }}>
          出處：{YOGA_SOURCE_NOTE[info.source]}
        </p>
      ) : null}
    </details>
  );
}

export function YogaPanel({ chart, varga = 1 }: YogaPanelProps) {
  const prefs = usePrefs();
  const [filter, setFilter] = useState<YogaFilter>(DEFAULT_YOGA_FILTER);
  const [combustion, setCombustion] = useState<CombustionRule>("threshold");
  const methods = prefs?.vargaMethods;
  const yogas = useMemo(() => yogasOf(chart, varga, combustion, methods), [chart, varga, combustion, methods]);
  const shown = useMemo(() => filterYogas(yogas, filter), [yogas, filter]);
  const matched = yogas.filter((y) => y.matched).length;
  const skipped = YOGA_RULE_COUNT - yogas.length;
  const patch = (change: Partial<YogaFilter>) => setFilter((f) => ({ ...f, ...change }));

  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          狀態：
          <select value={filter.status} onChange={(e) => patch({ status: e.target.value as YogaStatusFilter })}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {YOGA_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="pill">
          分類：
          <select value={filter.category} onChange={(e) => patch({ category: e.target.value as YogaFilter["category"] })}>
            <option value="all">全部分類</option>
            {YOGA_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {YOGA_CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="pill">
          星體：
          <select value={filter.graha} onChange={(e) => patch({ graha: e.target.value as YogaFilter["graha"] })}>
            <option value="all">全部星體</option>
            {YOGA_FILTER_GRAHAS.map((id) => (
              <option key={id} value={id}>
                {GRAHA_ZH[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="pill">
          出處：
          <select value={filter.source} onChange={(e) => patch({ source: e.target.value as YogaFilter["source"] })}>
            <option value="all">全部出處</option>
            {YOGA_SOURCES.map((s) => (
              <option key={s} value={s}>
                {YOGA_SOURCE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <span className="spacer" />
        <span className="muted small">本命 D{varga}</span>
      </div>
      <div className="row">
        <label className="pill">
          <span style={{ whiteSpace: "nowrap" }}>搜尋：</span>
          <input
            type="search"
            value={filter.query}
            onChange={(e) => patch({ query: e.target.value })}
            placeholder="Yoga 名稱或條件"
            aria-label="搜尋 Yoga 名稱或條件"
          />
        </label>
        <label className="pill" title="只影響「被太陽燃燒」的提示，例如 Budhaditya Yoga 的水星">
          燃燒條件：
          <select value={combustion} onChange={(e) => setCombustion(e.target.value as CombustionRule)}>
            {COMBUSTION_RULES.map((r) => (
              <option key={r} value={r}>
                {COMBUSTION_RULE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="pill" onClick={() => setFilter(DEFAULT_YOGA_FILTER)}>
          清除篩選
        </button>
      </div>
      <p className="muted small" aria-live="polite">
        顯示 {shown.length} ／ {yogas.length} 條；這張盤成立 {matched} 條。
        {skipped > 0 ? `另有 ${skipped} 條需要上升星座才能判斷，因為出生時間不明而略過。` : ""}
        {varga > 1 ? `目前依 D${varga} 分盤裡的星座與宮位判定；逆行與燃燒沿用本命 D1。` : ""}
      </p>
      {shown.length === 0 ? <p>沒有符合篩選條件的 Yoga。</p> : null}
      <div>
        {shown.map((y) => (
          <YogaRow key={y.rule} yoga={y} open={y.matched && shown.length <= 4} />
        ))}
      </div>
      <p className="muted small">
        Yoga 是否成立只代表盤面符合條件；實際表現還要看星的強弱與 Dasha，各派的判定條件也不盡相同。
        Nabhasa 的 Sankhya 類（Gola 到 Veena）只算七曜占了幾個星座，古典上其他 Nabhasa Yoga 成立時不另外計。
      </p>
    </div>
  );
}
