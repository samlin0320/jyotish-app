// SPDX-License-Identifier: AGPL-3.0-only
// 「大運」分頁：可以選體系、起點與顯示樣式。
// 表格樣式列出主運與次運；樹狀樣式可以逐層點開。
// Narayana 等五種星座運另外有「計算選項與判定依據」：可以改細部算法，並列出起運星座與各星座的主星、年數是怎麼定的。
"use client";

import { useMemo, useState } from "react";
import { DAY_MS } from "@/core/constants";
import {
  DASHA_START_POINTS,
  DASHA_SYSTEMS,
  computeDasha,
  dashaSystemInfo,
  isRashiDashaId,
  type DashaResult,
  type RashiDashaBasis,
} from "@/core/dashaSystems";
import type { RashiDashaId, RashiLordReason, RashiSeedBasis } from "@/core/rashiDasha";
import { validRashiDashaOptions, type RashiDashaOptions } from "@/core/rashiDashaOptions";
import type { ChartFacts, GrahaId } from "@/core/types";
import {
  DASHA_LEVEL_NAME,
  DASHA_START_LABEL,
  DASHA_TREE_DEPTH,
  dashaChildrenOf,
  dashaLordName,
  taraOf,
  validDashaStart,
  validDashaSystem,
  type AnyDashaPeriod,
} from "@/lib/dashaView";
import { formatDate, formatDateTime, formatSpan } from "@/lib/format";
import { GRAHA_ZH, RASHI_ZH } from "@/lib/names";
import { DEFAULT_PREFS, setPrefs, usePrefs } from "@/lib/storage";
import { RashiDashaSettings } from "../settings/rashi-dasha-settings";

const saveRashiOptions = (value: RashiDashaOptions) => setPrefs({ rashiDasha: value });

const SEED_BASIS_TEXT: Record<RashiSeedBasis, string> = {
  strongerOfLagnaSeventh: "上升星座與第七宮裡較強的一個",
  sreeLagna: "Sree Lagna 所在的星座",
  strongestKendra: "Sree Lagna 的始宮裡最強的星座",
  ninthHouse: "第九宮",
  lagna: "上升星座",
  fourthFromLagna: "從上升星座依順逆方向數的第四個星座",
};

/** 天蠍座、水瓶座的主星是怎麼選出來的；只有一顆主星的星座不用說明 */
const LORD_REASON_TEXT: Record<RashiLordReason, string> = {
  single: "",
  traditional: "設定為只用火星、土星",
  bothInSign: "兩顆主星都在這個星座",
  otherInSign: "另一顆主星就在這個星座",
  occupants: "同座的星較多",
  aspects: "木星、水星與所在星座主星的同座或相位較多",
  exalted: "擢升",
  modality: "所在星座的性質較強（變動 > 固定 > 啟動）",
  years: "算出來的年數較長",
  tied: "分不出強弱，用原本的主星",
};

function RashiBasis({
  system,
  basis,
  options,
}: {
  system: RashiDashaId;
  basis: RashiDashaBasis | undefined;
  options: RashiDashaOptions;
}) {
  return (
    <details className="settings-group">
      <summary>計算選項與判定依據</summary>
      <div className="stack">
        <RashiDashaSettings system={system} value={options} onChange={saveRashiOptions} idPrefix="dasha-panel" />
        {basis ? (
          <>
            <p className="muted small">
              從{RASHI_ZH[basis.seed]}起運（{SEED_BASIS_TEXT[basis.seedBasis]}），
              {system === "drig" ? `第一組${basis.forward ? "順" : "逆"}行，三組的方向各自決定` : basis.forward ? "順行" : "逆行"}
              。{basis.cycles === 2 ? "排兩輪，第二輪每個星座是 12 年減第一輪的年數。" : "只排一輪。"}
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">星座</th>
                    <th scope="col">主星</th>
                    <th scope="col">第一輪年數</th>
                    <th scope="col">主星怎麼選的</th>
                  </tr>
                </thead>
                <tbody>
                  {basis.years.map((years, rashi) => (
                    <tr key={rashi}>
                      <th scope="row">{RASHI_ZH[rashi]}</th>
                      <td>{GRAHA_ZH[basis.lords[rashi]]}</td>
                      <td>{years}</td>
                      <td>{LORD_REASON_TEXT[basis.lordReasons[rashi]]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </details>
  );
}

interface Shared {
  chart: ChartFacts;
  result: DashaResult;
  now: number;
  tzId: string;
  showTara: boolean;
  /** 樹狀列表可以展開到第幾層 */
  treeDepth: number;
}

function Lord({ shared, period }: { shared: Shared; period: AnyDashaPeriod }) {
  const { chart, result, showTara } = shared;
  const tara = showTara && result.lordKind === "graha" ? taraOf(chart, period.lord as GrahaId) : null;
  return (
    <>
      {dashaLordName(result, period)}
      {tara ? (
        <span className="tara" title={tara.name}>
          {tara.zh}
        </span>
      ) : null}
    </>
  );
}

const isCurrent = (p: AnyDashaPeriod, now: number) => now >= p.start && now < p.end;

function DashaTable({ shared }: { shared: Shared }) {
  const { chart, result, now, tzId } = shared;
  const birthUtc = chart.meta.utc;
  const rows = result.periods
    .filter((maha) => maha.end > birthUtc)
    .flatMap((maha) =>
      dashaChildrenOf(result, maha)
        .filter((antar) => antar.end > birthUtc)
        .map((antar) => ({ maha, antar })),
    );
  return (
    <div className="table-wrap data-table dasha-table">
      <table>
        <caption className="sr-only">主運與次運的起訖日期</caption>
        <thead>
          <tr>
            <th scope="col">主運</th>
            <th scope="col">次運</th>
            <th scope="col">開始</th>
            <th scope="col">結束</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ maha, antar }) => {
            const current = isCurrent(antar, now);
            return (
              <tr key={`${maha.start}:${antar.start}`} className={current ? "current" : undefined} aria-current={current ? "true" : undefined}>
                <td>
                  <Lord shared={shared} period={maha} />
                </td>
                <td>
                  <Lord shared={shared} period={antar} />
                </td>
                <td className="num">{antar.start < birthUtc ? "出生" : formatDate(antar.start, tzId)}</td>
                <td className="num">{formatDate(antar.end, tzId)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DashaTree({ shared, periods }: { shared: Shared; periods: AnyDashaPeriod[] }) {
  const { chart, result, now, tzId, treeDepth } = shared;
  const birthUtc = chart.meta.utc;
  const yearMs = result.yearDays * DAY_MS;
  const [open, setOpen] = useState<number | null>(() => periods.find((p) => isCurrent(p, now))?.start ?? null);
  const age = (t: number) => (Math.max(0, t - birthUtc) / yearMs).toFixed(1);
  // 不到三天的期間連時間一起寫，否則起訖看起來是同一天
  const stamp = (p: AnyDashaPeriod, t: number) => (p.end - p.start < 3 * DAY_MS ? formatDateTime(t, tzId) : formatDate(t, tzId));
  return (
    <ul className="dasha-list">
      {periods
        .filter((p) => p.end > birthUtc)
        .map((p) => {
          const current = isCurrent(p, now);
          const expandable = p.level < treeDepth;
          const expanded = expandable && open === p.start;
          const body = (
            <>
              <span className="tag" title={DASHA_LEVEL_NAME[p.level - 1]}>
                L{p.level}
              </span>
              <span className="dasha-lord">
                <Lord shared={shared} period={p} />
                {current ? <span className="tag">現在</span> : null}
              </span>
              <span className="dates">
                {p.start < birthUtc ? "出生" : stamp(p, p.start)} – {stamp(p, p.end)}
                {p.level === 1 ? `（${age(p.start)}–${age(p.end)} 歲）` : ""}
              </span>
            </>
          );
          return (
            <li key={p.start}>
              {expandable ? (
                <button
                  type="button"
                  className={`dasha-row${current ? " current" : ""}`}
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : p.start)}
                >
                  <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                  {body}
                </button>
              ) : (
                <div className={`dasha-row${current ? " current" : ""}`}>{body}</div>
              )}
              {expanded ? <DashaTree shared={shared} periods={dashaChildrenOf(result, p)} /> : null}
            </li>
          );
        })}
    </ul>
  );
}

export function DashaPanel({ chart, now, tzId }: { chart: ChartFacts; now: number; tzId: string }) {
  const prefs = usePrefs() ?? DEFAULT_PREFS;
  const system = validDashaSystem(prefs.dashaSystem);
  const start = validDashaStart(prefs.dashaStart);
  const info = dashaSystemInfo(system);
  const storedOptions = prefs.rashiDasha;
  const rashiOptions = useMemo(() => validRashiDashaOptions(storedOptions), [storedOptions]);
  const result = useMemo(
    () => computeDasha(chart, system, start, chart.meta.dashaYearDays, 2, rashiOptions),
    [chart, system, start, rashiOptions],
  );
  const rashiSystem = isRashiDashaId(system) ? system : null;
  const basis = result?.lordKind === "rashi" ? result.basis : undefined;
  const rashiBasis = rashiSystem ? <RashiBasis system={rashiSystem} basis={basis} options={rashiOptions} /> : null;

  const controls = (
    <div className="row dasha-controls">
      <label className="pill">
        體系：
        <select value={system} onChange={(e) => setPrefs({ dashaSystem: e.target.value })}>
          {DASHA_SYSTEMS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="pill">
        起點：
        <select value={start} disabled={!info.usesStartPoint} onChange={(e) => setPrefs({ dashaStart: e.target.value })}>
          {DASHA_START_POINTS.map((id) => (
            <option key={id} value={id}>
              {DASHA_START_LABEL[id]}
            </option>
          ))}
        </select>
      </label>
      <label className="pill">
        樣式：
        <select value={prefs.dashaStyle} onChange={(e) => setPrefs({ dashaStyle: e.target.value as "table" | "tree" })}>
          <option value="table">二層表</option>
          <option value="tree">樹狀</option>
        </select>
      </label>
    </div>
  );

  if (!result) {
    return (
      <div className="stack">
        {controls}
        <p className="notice">
          {info.usesStartPoint
            ? "出生時間不明，沒有上升點，無法從上升起算。請把起點改成月亮或其他星。"
            : `出生時間不明，沒有上升點，${info.name} Dasha 要從上升星座起算，排不出來。`}
        </p>
      </div>
    );
  }

  const treeDepth = Math.min(DASHA_TREE_DEPTH, info.maxLevels ?? DASHA_TREE_DEPTH);
  const shared: Shared = { chart, result, now, tzId, showTara: prefs.dashaTara, treeDepth };
  const tiedCoLords = result.lordKind === "rashi" ? (result.tiedCoLords ?? []) : [];
  // 現在走到哪一段：往下找三層
  const path: AnyDashaPeriod[] = [];
  let nodes: AnyDashaPeriod[] = result.periods;
  for (let level = 1; level <= 3 && nodes.length > 0; level++) {
    const hit = nodes.find((p) => isCurrent(p, now));
    if (!hit) break;
    path.push(hit);
    nodes = dashaChildrenOf(result, hit);
  }
  const maha = path[0];
  const first = result.periods[0];
  const last = result.periods[result.periods.length - 1];
  const cycleYears = Math.round((last.end - first.start) / (result.yearDays * DAY_MS));

  return (
    <div className="stack">
      {controls}
      {maha ? (
        <section className="card stack" aria-labelledby="dasha-now-title">
          <h2 id="dasha-now-title">現在走到哪裡</h2>
          <dl className="facts">
            {path.map((p) => (
              <div key={p.level} style={{ display: "contents" }}>
                <dt>{DASHA_LEVEL_NAME[p.level - 1]}</dt>
                <dd>
                  <Lord shared={shared} period={p} />
                  <span className="muted small">
                    到 {formatDate(p.end, tzId)}（還有 {formatSpan(p.end - now)}）
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <div
            className="progress"
            role="progressbar"
            aria-label={`${dashaLordName(result, maha)} Mahadasha 的進度`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(((now - maha.start) / (maha.end - maha.start)) * 100)}
          >
            <span style={{ inlineSize: `${((now - maha.start) / (maha.end - maha.start)) * 100}%` }} />
          </div>
        </section>
      ) : (
        <p className="notice">今天不在這張盤這一輪 {info.name} Dasha 的範圍內。</p>
      )}
      <section aria-labelledby="dasha-all-title" className="stack">
        <h2 id="dasha-all-title">{info.name} Dasha 全表</h2>
        <p className="muted small">
          {info.usesStartPoint
            ? `這一輪共約 ${cycleYears} 年，從${DASHA_START_LABEL[start]}所在的星宿起算。`
            : `${basis?.cycles === 1 ? "這一輪" : "兩輪"}共約 ${cycleYears} 年；起運的星座、順序與各星座的年數由命盤配置決定，不看「起點」設定。這個體系只排主運與次運兩層。`}
          日期以出生地的時區顯示，一年以 {result.yearDays} 天計（可在設定頁更改）。
          {prefs.dashaStyle === "tree" ? `點一段可以展開下一層，最多到第 ${treeDepth} 層。` : ""}
        </p>
        {tiedCoLords.length > 0 ? (
          <p className="notice">
            {tiedCoLords.map((rashi) => RASHI_ZH[rashi]).join("、")}的兩顆主星依規則分不出強弱，這張表改用傳統的主星（
            {tiedCoLords.map((rashi) => (rashi === 7 ? "Mangal" : "Shani")).join("、")}）來排。
          </p>
        ) : null}
        {rashiBasis}
        {prefs.dashaStyle === "tree" ? <DashaTree shared={shared} periods={result.periods} /> : <DashaTable shared={shared} />}
        <p className="muted small">
          各主運的長度：
          {result.periods.map((p) => `${dashaLordName(result, p)} ${formatYears((p.end - p.start) / (result.yearDays * DAY_MS))} 年`).join("、")}。
        </p>
      </section>
    </div>
  );
}

function formatYears(years: number): string {
  const rounded = Math.round(years * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}
