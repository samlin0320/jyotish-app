// SPDX-License-Identifier: AGPL-3.0-only
// 合盤的資料表格：雙人相位清單、互落宮位、組合盤與 Davison 盤的星體表、互動次數統計，以及合盤的容許度設定。
"use client";

import { ASPECTS, MAX_ORB } from "@/western/constants";
import {
  ASPECT_ANGLE,
  ASPECT_SHORT_ZH,
  ASPECT_ZH,
  PHASE_ZH,
  POINT_ZH,
  SIGN_ZH,
  formatArc,
} from "@/western/names";
import type { CrossAspect, HouseOverlayEntry, SynastryStats } from "@/western/synastry";
import type { PointId } from "@/western/types";
import { AspectGlyph, PointGlyph, SignGlyph } from "../Glyph";
import type { WheelMark } from "./geometry";
import {
  DEFAULT_SYNASTRY_ORBS,
  resetSynastryPrefs,
  setSynastryPrefs,
  type SynastryPrefs,
} from "./prefs";
import type { SynastrySelection } from "./SynastryWheel";

function Position({ sign, degree }: { sign: number; degree: number }) {
  return (
    <span className="w-position">
      <SignGlyph sign={sign} />
      <span>{SIGN_ZH[sign]}</span>
      <span className="num">{formatArc(degree)}</span>
    </span>
  );
}

function PointName({ id }: { id: PointId }) {
  return (
    <span className="w-name">
      <PointGlyph id={id} />
      <span>{POINT_ZH[id]}</span>
    </span>
  );
}

/** 雙人相位清單，差距小的排前面 */
export function CrossAspectList({
  aspects,
  aLabel,
  bLabel,
  selected,
  onSelect,
}: {
  aspects: CrossAspect[];
  aLabel: string;
  bLabel: string;
  selected: SynastrySelection | null;
  onSelect: (selection: SynastrySelection) => void;
}) {
  if (aspects.length === 0) {
    return <p className="muted">在目前的容許度內沒有任何雙人相位。可以在「合盤設定」裡把容許度放寬。</p>;
  }
  const sorted = [...aspects].sort((x, y) => x.orb - y.orb);
  const marked = (side: "a" | "b", id: PointId) => selected?.side === side && selected.id === id;
  return (
    <div className="table-wrap">
      <table className="table w-table">
        <caption className="sr-only">
          {aLabel}與{bLabel}之間的相位，差距由小到大
        </caption>
        <thead>
          <tr>
            <th scope="col">{aLabel}</th>
            <th scope="col">相位</th>
            <th scope="col">{bLabel}</th>
            <th scope="col" className="num">
              差距
            </th>
            <th scope="col">狀態</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((x) => (
            <tr
              key={`${x.a}-${x.b}`}
              className={marked("a", x.a) || marked("b", x.b) ? "selected" : undefined}
            >
              <th scope="row">
                <button
                  type="button"
                  className="w-row-button"
                  aria-pressed={marked("a", x.a)}
                  onClick={() => onSelect({ side: "a", id: x.a })}
                >
                  <PointName id={x.a} />
                </button>
              </th>
              <td>
                <span className={`w-name w-aspect-${x.type}`}>
                  <AspectGlyph type={x.type} />
                  <span>{ASPECT_ZH[x.type]}</span>
                  <span className="muted num">{ASPECT_ANGLE[x.type]}°</span>
                </span>
              </td>
              <td>
                <button
                  type="button"
                  className="w-row-button"
                  aria-pressed={marked("b", x.b)}
                  onClick={() => onSelect({ side: "b", id: x.b })}
                >
                  <PointName id={x.b} />
                </button>
              </td>
              <td className="num">{formatArc(x.orb)}</td>
              <td>{PHASE_ZH[x.phase]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 一個方向的互落宮位 */
export function OverlayTable({
  entries,
  fromLabel,
  toLabel,
}: {
  entries: HouseOverlayEntry[] | null;
  fromLabel: string;
  toLabel: string;
}) {
  if (!entries) {
    return (
      <p className="muted">
        {toLabel}的出生時間不明，算不出宮位，所以看不出{fromLabel}的星體落在{toLabel}盤的哪一宮。
      </p>
    );
  }
  const byHouse = new Map<number, PointId[]>();
  for (const entry of entries) {
    const list = byHouse.get(entry.house) ?? [];
    list.push(entry.point);
    byHouse.set(entry.house, list);
  }
  return (
    <div className="stack">
      <div className="table-wrap">
        <table className="table w-table">
          <caption className="sr-only">
            {fromLabel}的星體落在{toLabel}盤的宮位
          </caption>
          <thead>
            <tr>
              <th scope="col">{fromLabel}的星體</th>
              <th scope="col" className="num">
                落在{toLabel}的
              </th>
              <th scope="col">黃經</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.point}>
                <th scope="row">
                  <PointName id={entry.point} />
                </th>
                <td className="num">第 {entry.house} 宮</td>
                <td>
                  <Position
                    sign={Math.floor(entry.longitude / 30)}
                    degree={entry.longitude - Math.floor(entry.longitude / 30) * 30}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-wrap">
        <table className="table w-table">
          <caption className="sr-only">
            依{toLabel}的宮位整理{fromLabel}的星體
          </caption>
          <thead>
            <tr>
              <th scope="col" className="num">
                {toLabel}的宮位
              </th>
              <th scope="col">{fromLabel}落在這一宮的星體</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((house) => (
              <tr key={house}>
                <th scope="row" className="num">
                  第 {house} 宮
                </th>
                <td>
                  {byHouse.has(house) ? (
                    <span className="w-name-list">
                      {byHouse.get(house)!.map((id) => (
                        <PointName key={id} id={id} />
                      ))}
                    </span>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** 組合盤與 Davison 盤的星體表 */
export function MarkTable({
  points,
  caption,
  selected,
  onSelect,
  ambiguous,
}: {
  points: WheelMark[];
  caption: string;
  selected: PointId | null;
  onSelect: (id: PointId) => void;
  /** 中點有兩個候選的星體（只有組合盤會有） */
  ambiguous?: Set<PointId>;
}) {
  return (
    <div className="table-wrap">
      <table className="table w-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">星體</th>
            <th scope="col">位置</th>
            <th scope="col" className="num">
              宮位
            </th>
            <th scope="col">狀態</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.id} className={p.id === selected ? "selected" : undefined}>
              <th scope="row">
                <button
                  type="button"
                  className="w-row-button"
                  aria-pressed={p.id === selected}
                  onClick={() => onSelect(p.id)}
                >
                  <PointName id={p.id} />
                </button>
              </th>
              <td>
                <Position sign={p.sign} degree={p.degree} />
              </td>
              <td className="num">{p.house !== null ? `第 ${p.house} 宮` : "—"}</td>
              <td>
                {p.retrograde ? <span className="w-retro-tag">逆行</span> : null}
                {ambiguous?.has(p.id) ? <span className="w-syn-warn-tag">中點不唯一</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 只呈現數字：各類相位的數量，以及誰被對方觸及得最多 */
export function StatsPanel({
  stats,
  aLabel,
  bLabel,
}: {
  stats: SynastryStats;
  aLabel: string;
  bLabel: string;
}) {
  const touched = (list: SynastryStats["aTouched"]) => list.filter((x) => x.count > 0);
  return (
    <div className="stack">
      <p className="w-syn-total">
        雙人相位共 <strong>{stats.total}</strong> 組
      </p>
      <dl className="w-syn-counts">
        {ASPECTS.map(({ id }) => (
          <div key={id}>
            <dt>
              <span className={`w-name w-aspect-${id}`}>
                <AspectGlyph type={id} />
                <span>{ASPECT_SHORT_ZH[id]}</span>
              </span>
            </dt>
            <dd className="num">{stats.byType[id]}</dd>
          </div>
        ))}
      </dl>
      <dl className="w-syn-counts">
        <div>
          <dt>入相</dt>
          <dd className="num">{stats.byPhase.applying}</dd>
        </div>
        <div>
          <dt>出相</dt>
          <dd className="num">{stats.byPhase.separating}</dd>
        </div>
        <div>
          <dt>正相位</dt>
          <dd className="num">{stats.byPhase.exact}</dd>
        </div>
      </dl>

      <div className="w-syn-touch-grid">
        {(
          [
            ["a", aLabel, bLabel, touched(stats.aTouched)],
            ["b", bLabel, aLabel, touched(stats.bTouched)],
          ] as const
        ).map(([side, owner, other, list]) => (
          // 同一張盤和自己合盤時兩邊的名稱相同，所以 key 用固定的 a／b，不能用名稱
          <div key={side} className="stack">
            <h3>
              {owner}的星體被{other}觸及的次數
            </h3>
            {list.length === 0 ? (
              <p className="muted">沒有任何星體被觸及。</p>
            ) : (
              <table className="table w-table">
                <caption className="sr-only">
                  {owner}的星體被{other}觸及的次數，由多到少
                </caption>
                <thead>
                  <tr>
                    <th scope="col">星體</th>
                    <th scope="col" className="num">
                      次數
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((x) => (
                    <tr key={x.point}>
                      <th scope="row">
                        <PointName id={x.point} />
                      </th>
                      <td className="num">{x.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ))}
      </div>
      <p className="muted small">
        這裡只呈現次數。數字多寡不代表好壞，也不代表關係的任何結論。
      </p>
    </div>
  );
}

/** 合盤的容許度設定，存在 western.synastry.v1，與本命盤的設定互不影響 */
export function SynastrySettingsForm({ prefs }: { prefs: SynastryPrefs }) {
  return (
    <div className="stack">
      <fieldset className="field">
        <legend>雙人相位的容許度（度）</legend>
        <div className="w-orb-grid">
          {ASPECTS.map(({ id }) => (
            <label key={id} className="w-orb-field">
              <span>
                {ASPECT_ZH[id]} {ASPECT_ANGLE[id]}°
              </span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={MAX_ORB}
                step={0.5}
                value={prefs.orbs[id]}
                onChange={(e) => {
                  const v = e.target.valueAsNumber;
                  if (Number.isFinite(v)) setSynastryPrefs({ orbs: { ...prefs.orbs, [id]: v } });
                }}
              />
            </label>
          ))}
        </div>
        <span className="hint">
          這一組容許度只用在合盤，和本命盤的設定分開存放。預設比本命盤緊一些（合相 {DEFAULT_SYNASTRY_ORBS.conjunction}
          °、其餘 {DEFAULT_SYNASTRY_ORBS.trine}°），雙人相位才不會多到看不出重點。差距在容許度以內（含剛好相等）就算成相位。
        </span>
      </fieldset>

      <div className="field">
        <label style={{ fontWeight: 400, display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
          <input
            type="checkbox"
            checked={prefs.showDegrees}
            onChange={(e) => setSynastryPrefs({ showDegrees: e.target.checked })}
          />
          在圓盤的星體旁標出度數
        </label>
      </div>

      <p className="muted small">
        宮位制、交點種類與組合盤／Davison 盤的排法沿用本命盤的「排盤設定」。
      </p>

      <div className="row">
        <form method="dialog">
          <button className="button primary">完成</button>
        </form>
        <button type="button" className="button" onClick={() => resetSynastryPrefs()}>
          回復預設值
        </button>
      </div>
    </div>
  );
}
