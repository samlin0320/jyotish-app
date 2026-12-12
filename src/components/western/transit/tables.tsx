// SPDX-License-Identifier: AGPL-3.0-only
// 行運／推運頁面的資料表格：外圈星體位置、外圈對本命的相位、近期重要行運的日期。
"use client";

import { AspectGlyph, PointGlyph, SignGlyph } from "@/components/western/Glyph";
import { formatDateTime } from "@/lib/format";
import type { EventRow, MaleficTag } from "@/western/eventFilters";
import { ASPECT_ANGLE, ASPECT_ZH, PHASE_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { CrossAspect, DerivedChart, MovingPosition, TransitEvent } from "@/western/transits";
import type { PointId, WesternChart } from "@/western/types";
import type { WheelSelection } from "./BiWheelSvg";
import { ingressVerb } from "./eventText";
import { MALEFIC_TAG_HINT_ZH, MALEFIC_TAG_ZH, houseNoteZh, rolesZh } from "./maleficNames";
import { MOVING_LABEL_ZH, SPEED_LABEL_ZH } from "./names";

/** 表格裡的排列順序：行星 → 軸點 → 交點 → 虛點 */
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
  "mc",
  "northNode",
  "southNode",
  "lilith",
  "fortune",
];

function ordered<T extends { id: PointId }>(items: T[]): T[] {
  return TABLE_ORDER.flatMap((id) => items.filter((p) => p.id === id));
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

function signedArc(degree: number): string {
  return `${degree < 0 ? "−" : "+"}${formatArc(Math.abs(degree))}`;
}

/* ---------- 外圈星體位置 ---------- */

export function MovingTable({
  chart,
  natal,
  selected,
  onSelect,
}: {
  chart: DerivedChart;
  natal: WesternChart;
  selected: WheelSelection | null;
  onSelect: (selection: WheelSelection) => void;
}) {
  const hasHouses = natal.houses !== null;
  const natalById = new Map(natal.points.map((p) => [p.id, p]));
  const isSelected = (p: MovingPosition) => selected?.ring === "moving" && selected.id === p.id;
  return (
    <div className="table-wrap">
      <table className="w-table">
        <caption className="sr-only">{MOVING_LABEL_ZH[chart.technique]}位置表</caption>
        <thead>
          <tr>
            <th scope="col">{MOVING_LABEL_ZH[chart.technique]}</th>
            <th scope="col">黃道經度</th>
            {hasHouses ? <th scope="col">本命宮</th> : null}
            <th scope="col">狀態</th>
            <th scope="col">{SPEED_LABEL_ZH[chart.technique]}</th>
            <th scope="col">本命位置</th>
          </tr>
        </thead>
        <tbody>
          {ordered(chart.points).map((p) => {
            const source = natalById.get(p.id);
            return (
              <tr key={p.id} className={isSelected(p) ? "selected" : undefined}>
                <th scope="row">
                  <button
                    type="button"
                    className="w-row-button"
                    aria-pressed={isSelected(p)}
                    onClick={() => onSelect({ ring: "moving", id: p.id })}
                  >
                    <PointName id={p.id} />
                  </button>
                </th>
                <td>
                  <Position sign={p.sign} degree={p.degree} />
                </td>
                {hasHouses ? <td className="num">{p.house}</td> : null}
                <td>{p.retrograde ? "逆行" : ""}</td>
                <td className="num">{signedArc(p.speed)}</td>
                <td>{source ? <Position sign={source.sign} degree={source.degree} /> : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 外圈對本命的相位 ---------- */

function sortCross(aspects: CrossAspect[]): CrossAspect[] {
  const rank = (id: PointId) => {
    const i = TABLE_ORDER.indexOf(id);
    return i < 0 ? TABLE_ORDER.length : i;
  };
  return [...aspects].sort(
    (a, b) => rank(a.moving) - rank(b.moving) || rank(a.natal) - rank(b.natal) || a.orb - b.orb,
  );
}

export function CrossAspectTable({
  chart,
  selected,
  onSelect,
}: {
  chart: DerivedChart;
  selected: WheelSelection | null;
  onSelect: (selection: WheelSelection) => void;
}) {
  const filtered = selected
    ? chart.aspects.filter((a) => (selected.ring === "moving" ? a.moving === selected.id : a.natal === selected.id))
    : chart.aspects;
  const list = sortCross(filtered);
  return (
    <div className="stack">
      {selected ? (
        <p className="muted small" style={{ margin: 0 }}>
          只列出{selected.ring === "moving" ? MOVING_LABEL_ZH[chart.technique] : "本命"}
          {POINT_ZH[selected.id]}的相位。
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
            <caption className="sr-only">{MOVING_LABEL_ZH[chart.technique]}對本命的相位</caption>
            <thead>
              <tr>
                <th scope="col">{MOVING_LABEL_ZH[chart.technique]}</th>
                <th scope="col">相位</th>
                <th scope="col">本命星體</th>
                <th scope="col">差距</th>
                <th scope="col">入相／出相</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={`${a.moving}-${a.natal}-${a.type}`}>
                  <td>
                    <button
                      type="button"
                      className="w-row-button"
                      onClick={() => onSelect({ ring: "moving", id: a.moving })}
                    >
                      <PointName id={a.moving} />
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
                      onClick={() => onSelect({ ring: "natal", id: a.natal })}
                    >
                      <PointName id={a.natal} />
                    </button>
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

/* ---------- 近期重要行運的日期 ---------- */

export function EventTable({
  events,
  total,
  omittedBefore,
  omittedAfter,
  truncated,
  tzId,
  now,
}: {
  /** 已經截到畫面放得下的筆數 */
  events: TransitEvent[];
  /** 這段期間一共幾筆 */
  total: number;
  omittedBefore: number;
  omittedAfter: number;
  truncated: boolean;
  tzId: string;
  now: number;
}) {
  if (total === 0) {
    return <p className="muted">這段期間裡沒有成立的正相位。可以把期間拉長，或在設定裡納入走得快的星體。</p>;
  }
  const nextIndex = events.findIndex((e) => e.utc >= now);
  return (
    <div className="stack">
      <p className="muted small" style={{ margin: 0 }}>
        共 {total} 筆，依日期排列。
        {truncated ? "搜尋的筆數已達上限，有些事件沒有列出；請縮短期間，或在設定裡不納入月亮。" : ""}
        {omittedBefore > 0 || omittedAfter > 0
          ? `筆數太多，只列出最接近指定時刻的 ${events.length} 筆（較早的 ${omittedBefore} 筆、較晚的 ${omittedAfter} 筆沒有列出）。`
          : ""}
        同一個相位在外行星逆行時會成立三次（順行、逆行、再順行）。
      </p>
      <div className="table-wrap t-event-wrap">
        <table className="w-table">
          <caption className="sr-only">近期重要行運的日期</caption>
          <thead>
            <tr>
              <th scope="col">日期時間</th>
              <th scope="col">行運星</th>
              <th scope="col">相位</th>
              <th scope="col">本命星</th>
              <th scope="col">行運星狀態</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e, i) => (
              <tr
                key={`${e.moving}-${e.natal}-${e.type}-${e.utc}`}
                className={`${e.utc < now ? "t-past" : ""}${i === nextIndex ? " t-next" : ""}`}
              >
                <th scope="row" className="num">
                  {formatDateTime(e.utc, tzId)}
                  {i === nextIndex ? <span className="tag">接下來</span> : null}
                </th>
                <td>
                  <PointName id={e.moving} />
                </td>
                <td className={`w-aspect-${e.type}`}>
                  <span className="w-name">
                    <AspectGlyph type={e.type} />
                    <span>
                      {ASPECT_ZH[e.type]} {ASPECT_ANGLE[e.type]}°
                    </span>
                  </span>
                </td>
                <td>
                  <PointName id={e.natal} />
                </td>
                <td>{e.retrograde ? "逆行" : "順行"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- 危險日期：多了宮位、宮主星身分與凶星凶宮的標記 ---------- */

/** 凶宮後面的別名與順序，例如「危險宮(死亡順序3)」；不是凶宮時不畫 */
function HouseNote({ house }: { house: number }) {
  const note = houseNoteZh(house);
  return note ? <span className="t-house-note small">{note}</span> : null;
}

export function DangerTable({
  rows,
  omittedBefore,
  omittedAfter,
  hasHouses,
  tzId,
  now,
  natalReasons,
  onOpenDay,
}: {
  /** 已經篩選、也已經截到畫面放得下的筆數 */
  rows: EventRow[];
  /** 因為筆數太多而沒有列出的較早、較晚事件各有幾筆 */
  omittedBefore: number;
  omittedAfter: number;
  hasHouses: boolean;
  tzId: string;
  now: number;
  /** 本命凶星成立的理由，滑鼠停在標記上時顯示 */
  natalReasons: Map<PointId, string>;
  /** 點日期：看那一刻的星盤 */
  onOpenDay: (row: EventRow) => void;
}) {
  const nextIndex = rows.findIndex((e) => e.utc >= now);
  const tagTitle = (tag: MaleficTag, e: EventRow) =>
    tag === "natalMalefic" && e.kind === "aspect"
      ? (natalReasons.get(e.natal) ?? MALEFIC_TAG_HINT_ZH[tag])
      : MALEFIC_TAG_HINT_ZH[tag];
  return (
    <div className="stack">
      {omittedBefore > 0 || omittedAfter > 0 ? (
        <p className="muted small" style={{ margin: 0 }}>
          筆數太多，只列出最接近指定時刻的 {rows.length} 筆（較早的 {omittedBefore} 筆、較晚的 {omittedAfter}{" "}
          筆沒有列出）。用篩選或縮短期間可以看到其餘的。
        </p>
      ) : null}
      <div className="table-wrap t-event-wrap">
        <table className="w-table">
          <caption className="sr-only">危險日期</caption>
          <thead>
            <tr>
              <th scope="col">日期時間</th>
              <th scope="col">行運星</th>
              {hasHouses ? <th scope="col">行運宮位</th> : null}
              <th scope="col">相位／進宮</th>
              <th scope="col">本命星</th>
              {hasHouses ? <th scope="col">本命宮位</th> : null}
              <th scope="col">行運星狀態</th>
              <th scope="col">凶星凶宮</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e, i) => (
              <tr
                key={
                  e.kind === "ingress"
                    ? `${e.moving}-ingress-${e.house}-${e.utc}`
                    : `${e.moving}-${e.natal}-${e.type}-${e.utc}`
                }
                className={`${e.utc < now ? "t-past" : ""}${i === nextIndex ? " t-next" : ""}`}
              >
                <th scope="row" className="num">
                  <button
                    type="button"
                    className="link-button t-day-link"
                    title="看這一刻的星盤"
                    onClick={() => onOpenDay(e)}
                  >
                    {formatDateTime(e.utc, tzId)}
                  </button>
                  {i === nextIndex ? <span className="tag">接下來</span> : null}
                </th>
                <td>
                  <PointName id={e.moving} />
                </td>
                {hasHouses ? (
                  <td className="num">
                    {e.kind === "ingress" ? `${e.fromHouse} → ${e.house}` : (e.movingHouse ?? "—")}
                    {e.kind === "aspect" && e.movingHouse !== null ? <HouseNote house={e.movingHouse} /> : null}
                  </td>
                ) : null}
                {e.kind === "ingress" ? (
                  <>
                    <td className="t-ingress">{ingressVerb(e) === "進入" ? "進入" : "退回"}</td>
                    <td>
                      第 {e.house} 宮<span className="muted small">（宮頭）</span>
                      <HouseNote house={e.house} />
                    </td>
                    {hasHouses ? <td className="num">—</td> : null}
                  </>
                ) : (
                  <>
                    <td className={`w-aspect-${e.type}`}>
                      <span className="w-name">
                        <AspectGlyph type={e.type} />
                        <span>
                          {ASPECT_ZH[e.type]} {ASPECT_ANGLE[e.type]}°
                        </span>
                      </span>
                    </td>
                    <td>
                      <PointName id={e.natal} />
                      {rolesZh(e.natalRules) ? (
                        <span className="muted small">（{rolesZh(e.natalRules)}）</span>
                      ) : null}
                    </td>
                    {hasHouses ? (
                      <td className="num">
                        {e.natalHouse ?? "—"}
                        {e.natalHouse !== null ? <HouseNote house={e.natalHouse} /> : null}
                      </td>
                    ) : null}
                  </>
                )}
                <td>{e.retrograde ? "逆行" : "順行"}</td>
                <td className="t-tags">
                  {e.tags.map((tag) => (
                    <span key={tag} className={`tag t-tag-${tag}`} title={tagTitle(tag, e)}>
                      {MALEFIC_TAG_ZH[tag]}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
