// SPDX-License-Identifier: AGPL-3.0-only
// 圓盤旁的資料表格：行星位置、宮頭、相位清單，以及點選星體後的資訊卡。
"use client";

import { MODERN_CO_RULERS, SIGN_EXALTED, SIGN_RULERS } from "@/western/constants";
import {
  ASPECT_ANGLE,
  ASPECT_SHORT_ZH,
  ASPECT_ZH,
  DIGNITY_WESTERN_ZH,
  PHASE_ZH,
  POINT_ZH,
  SIGN_ZH,
  formatArc,
} from "@/western/names";
import type { Aspect, PointId, PointPosition, WesternChart } from "@/western/types";
import { AspectGlyph, PointGlyph, SignGlyph } from "./Glyph";

/** 表格裡的排列順序：行星 → 四個軸點 → 交點 → 虛點 */
const TABLE_ORDER: PointId[] = [
  "sun",
  "moon",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
  "asc",
  "ic",
  "dsc",
  "mc",
  "northNode",
  "southNode",
  "lilith",
  "fortune",
];

export function orderedPoints(chart: WesternChart): PointPosition[] {
  return TABLE_ORDER.flatMap((id) => chart.points.filter((p) => p.id === id));
}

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

function statusOf(p: PointPosition): string {
  const parts: string[] = [];
  if (p.retrograde) parts.push("逆行");
  if (p.dignity) parts.push(DIGNITY_WESTERN_ZH[p.dignity]);
  return parts.join("、");
}

function speedText(p: PointPosition): string {
  if (p.kind === "angle" || p.id === "fortune") return "—";
  return `${p.speed < 0 ? "−" : "+"}${formatArc(Math.abs(p.speed))}`;
}

/* ---------- 行星 ---------- */

export function PlanetTable({
  chart,
  selected,
  onSelect,
}: {
  chart: WesternChart;
  selected: PointId | null;
  onSelect: (id: PointId) => void;
}) {
  const timeKnown = chart.houses !== null;
  return (
    <div className="table-wrap">
      <table className="w-table">
        <caption className="sr-only">星體位置表</caption>
        <thead>
          <tr>
            <th scope="col">星體</th>
            <th scope="col">黃道經度</th>
            {timeKnown ? <th scope="col">落宮</th> : null}
            {timeKnown ? <th scope="col">主宰宮</th> : null}
            <th scope="col">狀態</th>
            <th scope="col">每日速度</th>
            <th scope="col">黃緯</th>
          </tr>
        </thead>
        <tbody>
          {orderedPoints(chart).map((p) => (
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
              {timeKnown ? <td className="num">{p.house}</td> : null}
              {timeKnown ? <td className="num">{p.rulesHouses.join("、")}</td> : null}
              <td>{statusOf(p)}</td>
              <td className="num">{speedText(p)}</td>
              <td className="num">{p.kind === "angle" || p.id === "fortune" ? "—" : formatArc(p.latitude)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 宮位 ---------- */

export function HouseTable({ chart, onSelect }: { chart: WesternChart; onSelect: (id: PointId) => void }) {
  if (!chart.houses) {
    return <p className="muted">出生時間不明，沒有宮位可以顯示。補上出生時間後就會出現宮頭表。</p>;
  }
  const occupants = (house: number) =>
    orderedPoints(chart).filter((p) => p.house === house && p.kind !== "angle" && p.id !== "southNode");
  return (
    <div className="table-wrap">
      <table className="w-table">
        <caption className="sr-only">宮頭表</caption>
        <thead>
          <tr>
            <th scope="col">宮位</th>
            <th scope="col">宮頭</th>
            <th scope="col">守護星</th>
            <th scope="col">擢升星</th>
            <th scope="col">宮內星體</th>
          </tr>
        </thead>
        <tbody>
          {chart.houses.cusps.map((c) => {
            const modern = MODERN_CO_RULERS[c.sign];
            const exalted = SIGN_EXALTED[c.sign];
            return (
              <tr key={c.house}>
                <th scope="row" className="num">
                  {c.house}
                </th>
                <td>
                  <Position sign={c.sign} degree={c.degree} />
                </td>
                <td>
                  <span className="w-name-list">
                    <PointName id={SIGN_RULERS[c.sign]} />
                    {modern ? <PointName id={modern} /> : null}
                  </span>
                </td>
                <td>{exalted ? <PointName id={exalted} /> : null}</td>
                <td>
                  <span className="w-name-list">
                    {occupants(c.house).map((p) => (
                      <button key={p.id} type="button" className="w-chip-button" onClick={() => onSelect(p.id)}>
                        <PointGlyph id={p.id} />
                        <span className="sr-only">{POINT_ZH[p.id]}</span>
                      </button>
                    ))}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 相位清單 ---------- */

function sortAspects(chart: WesternChart, aspects: Aspect[]): Aspect[] {
  const order = new Map(chart.points.map((p, i) => [p.id, i]));
  return [...aspects].sort(
    (x, y) => order.get(x.a)! - order.get(y.a)! || order.get(x.b)! - order.get(y.b)! || x.orb - y.orb,
  );
}

export function AspectTable({
  chart,
  selected,
  onSelect,
}: {
  chart: WesternChart;
  selected: PointId | null;
  onSelect: (id: PointId) => void;
}) {
  const list = sortAspects(
    chart,
    selected ? chart.aspects.filter((a) => a.a === selected || a.b === selected) : chart.aspects,
  );
  return (
    <div className="stack">
      {selected ? (
        <p className="muted small" style={{ margin: 0 }}>
          只列出{POINT_ZH[selected]}的相位。
          <button type="button" className="link-button" onClick={() => onSelect(selected)}>
            顯示全部
          </button>
        </p>
      ) : null}
      {list.length === 0 ? (
        <p className="muted">在目前的容許度內沒有相位。</p>
      ) : (
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">相位清單</caption>
            <thead>
              <tr>
                <th scope="col">星體</th>
                <th scope="col">相位</th>
                <th scope="col">星體</th>
                <th scope="col">差距</th>
                <th scope="col">入相／出相</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={`${a.a}-${a.b}`}>
                  <td>
                    <PointName id={a.a} />
                  </td>
                  <td className={`w-aspect-${a.type}`}>
                    <span className="w-name">
                      <AspectGlyph type={a.type} />
                      <span>
                        {ASPECT_ZH[a.type]} {ASPECT_ANGLE[a.type]}°
                      </span>
                    </span>
                  </td>
                  <td>
                    <PointName id={a.b} />
                  </td>
                  <td className="num">{formatArc(a.orb)}</td>
                  <td>{PHASE_ZH[a.phase]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------- 點選星體後的資訊卡 ---------- */

export function PointCard({ chart, point, onClose }: { chart: WesternChart; point: PointPosition; onClose: () => void }) {
  const aspects = sortAspects(
    chart,
    chart.aspects.filter((a) => a.a === point.id || a.b === point.id),
  );
  const other = (a: Aspect) => (a.a === point.id ? a.b : a.a);
  return (
    <section className="card stack w-point-card" aria-live="polite" aria-labelledby="w-point-card-title">
      <div className="row">
        <h2 id="w-point-card-title" style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>
          <PointName id={point.id} />
        </h2>
        <button type="button" className="button compact" onClick={onClose}>
          關閉
        </button>
      </div>
      <dl className="facts">
        <dt>位置</dt>
        <dd>
          <Position sign={point.sign} degree={point.degree} />
          {point.dignity ? <span className="tag">{DIGNITY_WESTERN_ZH[point.dignity]}</span> : null}
          {point.retrograde ? <span className="tag">逆行</span> : null}
        </dd>
        {point.house !== null ? (
          <>
            <dt>宮位</dt>
            <dd>第 {point.house} 宮</dd>
          </>
        ) : null}
        {point.rulesHouses.length > 0 ? (
          <>
            <dt>主宰</dt>
            <dd>第 {point.rulesHouses.join("、")} 宮的宮主星</dd>
          </>
        ) : null}
        <dt>相位</dt>
        <dd>
          {aspects.length === 0 ? (
            "在目前的容許度內沒有相位"
          ) : (
            <ul className="w-aspect-list">
              {aspects.map((a) => (
                <li key={`${a.a}-${a.b}`}>
                  <span>與</span>
                  <PointName id={other(a)} />
                  <span className={`w-name w-aspect-${a.type}`}>
                    <AspectGlyph type={a.type} />
                    {ASPECT_ZH[a.type]}（{ASPECT_SHORT_ZH[a.type]}）{ASPECT_ANGLE[a.type]}°
                  </span>
                  <span className="muted">
                    {PHASE_ZH[a.phase]} {formatArc(a.orb)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </dd>
      </dl>
    </section>
  );
}
