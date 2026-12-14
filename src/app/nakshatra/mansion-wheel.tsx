// SPDX-License-Identifier: AGPL-3.0-only
// 星宿關係的輪盤：以某一宿為起點，順時針排出二十七宿與各宿的關係、距離。
import { MANSIONS, mansionWheel, type MansionDistance } from "@/core/jyotish/mansion";
import { CYCLE_LABEL, DISTANCE_LABEL } from "@/lib/mansionView";

const SIZE = 360;
const CENTER = SIZE / 2;
const SPAN = 360 / 27;
const R_OUTER = 174;
const R_NAME = 144;
const R_RELATION = 116;
const R_CYCLE = 94;

function point(radius: number, degrees: number): string {
  const a = ((degrees - 90) * Math.PI) / 180;
  return `${(CENTER + radius * Math.cos(a)).toFixed(2)} ${(CENTER + radius * Math.sin(a)).toFixed(2)}`;
}

/** 兩個半徑、兩個角度之間的扇形環 */
function ringSector(outer: number, inner: number, from: number, to: number): string {
  const large = to - from > 180 ? 1 : 0;
  return `M ${point(outer, from)} A ${outer} ${outer} 0 ${large} 1 ${point(outer, to)} L ${point(inner, to)} A ${inner} ${inner} 0 ${large} 0 ${point(inner, from)} Z`;
}

function textAt(radius: number, degrees: number): { x: string; y: string } {
  const [x, y] = point(radius, degrees).split(" ");
  return { x, y };
}

const DISTANCE_CLASS: Record<MansionDistance, string> = {
  none: "mw-none",
  near: "mw-near",
  mid: "mw-mid",
  far: "mw-far",
};

export interface MansionWheelProps {
  /** 排在正上方的宿（MANSIONS 的序號） */
  center: number;
  /** 中央小字，例如「本命宿」 */
  caption: string;
  /** 要在盤上標出來的另一宿（例如對方的本命宿） */
  mark?: { mansion: number; label: string };
}

export function MansionWheel({ center, caption, mark }: MansionWheelProps) {
  const wheel = mansionWheel(center);
  const marked = mark ? wheel.find((w) => w.mansion === mark.mansion) : undefined;
  const summary =
    `以${MANSIONS[center]}宿為起點的二十七宿輪盤。` +
    (mark && marked ? `${mark.label}的${MANSIONS[mark.mansion]}宿在這張盤上是「${marked.relation.name}」${marked.relation.distance === "none" ? "" : `，${DISTANCE_LABEL[marked.relation.distance]}`}。` : "");

  return (
    <svg className="mw" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={summary}>
      {wheel.map(({ mansion, relation }, i) => {
        const from = (i - 0.5) * SPAN;
        const to = (i + 0.5) * SPAN;
        const isMark = mark?.mansion === mansion;
        return (
          <g key={mansion} className={isMark ? "mw-marked" : undefined}>
            <title>{`${MANSIONS[mansion]}宿：${relation.name}${relation.distance === "none" ? "" : `（${DISTANCE_LABEL[relation.distance]}）`}${isMark && mark ? `　${mark.label}` : ""}`}</title>
            <path className={i === 0 ? "mw-name-cell mw-self" : "mw-name-cell"} d={ringSector(R_OUTER, R_NAME, from, to)} />
            <path className={`mw-rel-cell ${DISTANCE_CLASS[relation.distance]}`} d={ringSector(R_NAME, R_RELATION, from, to)} />
            <text className={i === 0 ? "mw-name mw-self-text" : "mw-name"} {...textAt((R_OUTER + R_NAME) / 2, i * SPAN)}>
              {MANSIONS[mansion]}
            </text>
            <text className={relation.distance === "none" ? "mw-rel mw-none-text" : "mw-rel"} {...textAt((R_NAME + R_RELATION) / 2, i * SPAN)}>
              {relation.name}
            </text>
            {isMark ? <path className="mw-mark-outline" d={ringSector(R_OUTER, R_RELATION, from, to)} /> : null}
          </g>
        );
      })}
      {CYCLE_LABEL.map((label, cycle) => {
        const from = (cycle * 9 - 0.5) * SPAN;
        const to = (cycle * 9 + 8.5) * SPAN;
        return (
          <g key={label}>
            <path className="mw-cycle-cell" d={ringSector(R_RELATION, R_CYCLE, from, to)} />
            <text className="mw-cycle" {...textAt((R_RELATION + R_CYCLE) / 2, (from + to) / 2)}>
              {label}
            </text>
          </g>
        );
      })}
      <text className="mw-center-caption" x={CENTER} y={CENTER - 30}>
        {caption}
      </text>
      <text className="mw-center-name" x={CENTER} y={CENTER + 8}>
        {MANSIONS[center]}宿
      </text>
      {mark && marked ? (
        <text className="mw-center-mark" x={CENTER} y={CENTER + 40}>
          {mark.label}：{MANSIONS[mark.mansion]}宿・{marked.relation.name}
        </text>
      ) : null}
    </svg>
  );
}
