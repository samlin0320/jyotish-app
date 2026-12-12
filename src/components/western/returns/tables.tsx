// SPDX-License-Identifier: AGPL-3.0-only
// 返照盤旁的資料表格：返照星體的位置與落宮、返照對本命的相位、返照角與本命宮位的對應。
"use client";

import { AspectGlyph, PointGlyph, SignGlyph } from "@/components/western/Glyph";
import { ASPECT_ANGLE, ASPECT_ZH, DIGNITY_WESTERN_ZH, PHASE_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { AngleCrossing, CrossAspect } from "@/western/returns";
import type { Orbs, PointId, PointPosition, WesternChart } from "@/western/types";
import { ANGLE_SHORT_ZH, CROSSING_FROM_ZH } from "./labels";
import type { BiWheelSelection, WheelRing } from "./BiWheelSvg";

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

function ordered(chart: WesternChart): PointPosition[] {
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

function PointName({ id, ring }: { id: PointId; ring?: WheelRing }) {
  return (
    <span className="w-name">
      <PointGlyph id={id} />
      <span>
        {ring ? <span className="wr-ring-tag">{ring === "natal" ? "本命" : "返照"}</span> : null}
        {POINT_ZH[id]}
      </span>
    </span>
  );
}

function statusOf(p: PointPosition): string {
  const parts: string[] = [];
  if (p.retrograde) parts.push("逆行");
  if (p.dignity) parts.push(DIGNITY_WESTERN_ZH[p.dignity]);
  return parts.join("、");
}

/* ---------- 返照星體 ---------- */

export function ReturnPointTable({
  chart,
  natalHouses,
  selected,
  onSelect,
}: {
  chart: WesternChart;
  natalHouses: Partial<Record<PointId, number>>;
  selected: BiWheelSelection | null;
  onSelect: (selection: BiWheelSelection) => void;
}) {
  const hasNatalHouses = Object.keys(natalHouses).length > 0;
  return (
    <div className="table-wrap">
      <table className="w-table">
        <caption className="sr-only">返照盤的星體位置</caption>
        <thead>
          <tr>
            <th scope="col">星體</th>
            <th scope="col">黃道經度</th>
            <th scope="col">返照宮位</th>
            {hasNatalHouses ? <th scope="col">本命宮位</th> : null}
            <th scope="col">狀態</th>
            <th scope="col">每日速度</th>
          </tr>
        </thead>
        <tbody>
          {ordered(chart).map((p) => {
            const active = selected?.ring === "return" && selected.id === p.id;
            return (
              <tr key={p.id} className={active ? "selected" : undefined}>
                <th scope="row">
                  <button
                    type="button"
                    className="w-row-button"
                    aria-pressed={active}
                    onClick={() => onSelect({ ring: "return", id: p.id })}
                  >
                    <PointName id={p.id} />
                  </button>
                </th>
                <td>
                  <Position sign={p.sign} degree={p.degree} />
                </td>
                <td className="num">{p.house ?? "—"}</td>
                {hasNatalHouses ? <td className="num">{natalHouses[p.id] ?? "—"}</td> : null}
                <td>{statusOf(p)}</td>
                <td className="num">
                  {p.kind === "angle" || p.id === "fortune" ? "—" : `${p.speed < 0 ? "−" : "+"}${formatArc(Math.abs(p.speed))}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 返照對本命的相位 ---------- */

export function CrossAspectTable({
  aspects,
  orbs,
  selected,
  onSelect,
}: {
  aspects: CrossAspect[];
  orbs: Orbs;
  selected: BiWheelSelection | null;
  onSelect: (selection: BiWheelSelection) => void;
}) {
  const shown = selected
    ? aspects.filter((a) =>
        selected.ring === "return" ? a.returnPoint === selected.id : a.natalPoint === selected.id,
      )
    : aspects;
  return (
    <div className="stack">
      {selected ? (
        <p className="muted small" style={{ margin: 0 }}>
          只列出{selected.ring === "return" ? "返照" : "本命"}
          {POINT_ZH[selected.id]}的相位。
          <button type="button" className="link-button" onClick={() => onSelect(selected)}>
            顯示全部
          </button>
        </p>
      ) : null}
      {shown.length === 0 ? (
        <p className="muted">在目前的容許度內沒有跨盤相位。可以在返照設定裡把容許度放寬。</p>
      ) : (
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">返照盤對本命盤的相位</caption>
            <thead>
              <tr>
                <th scope="col">返照星體</th>
                <th scope="col">相位</th>
                <th scope="col">本命星體</th>
                <th scope="col">差距</th>
                <th scope="col">容許度</th>
                <th scope="col">入相／出相</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={`${a.returnPoint}-${a.natalPoint}-${a.type}`}>
                  <td>
                    <button
                      type="button"
                      className="w-row-button"
                      onClick={() => onSelect({ ring: "return", id: a.returnPoint })}
                    >
                      <PointName id={a.returnPoint} />
                    </button>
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
                    <button
                      type="button"
                      className="w-row-button"
                      onClick={() => onSelect({ ring: "natal", id: a.natalPoint })}
                    >
                      <PointName id={a.natalPoint} />
                    </button>
                  </td>
                  <td className="num">{formatArc(a.orb)}</td>
                  <td className="num">{orbs[a.type]}°</td>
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

/* ---------- 返照角與本命宮位的對應 ---------- */

export function AngleCrossingTable({ crossings }: { crossings: AngleCrossing[] }) {
  return (
    <div className="stack">
      <div className="table-wrap">
        <table className="w-table">
          <caption className="sr-only">返照角與本命宮位的對應</caption>
          <thead>
            <tr>
              <th scope="col">軸點</th>
              <th scope="col">黃道經度</th>
              <th scope="col">落在另一張盤的宮位</th>
            </tr>
          </thead>
          <tbody>
            {crossings.map((c) => {
              const sign = Math.floor((((c.longitude % 360) + 360) % 360) / 30);
              const other = c.from === "return" ? "本命" : "返照";
              return (
                <tr key={`${c.from}-${c.angle}`}>
                  <th scope="row">
                    <PointName id={c.angle} ring={c.from} />
                  </th>
                  <td>
                    <Position sign={sign} degree={c.longitude - sign * 30} />
                  </td>
                  <td>{c.house === null ? "—" : `${other}第 ${c.house} 宮`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        前兩列是返照盤的{ANGLE_SHORT_ZH.asc}、{ANGLE_SHORT_ZH.mc}落在本命的第幾宮，後兩列是本命的
        {ANGLE_SHORT_ZH.asc}、{ANGLE_SHORT_ZH.mc}落在返照盤的第幾宮。{CROSSING_FROM_ZH.natal}的
        {ANGLE_SHORT_ZH.asc}在本命盤上永遠是第一宮頭，所以這裡只看它在返照盤上的位置。
      </p>
    </div>
  );
}
