// SPDX-License-Identifier: AGPL-3.0-only
// 「特徵」分頁：一列一句話，列出互容、接納、映點、緊要度數、曜升度數與同度。
"use client";

import { ASPECT_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { ChartFeature, ReceptionKind } from "@/western/tables/features";
import type { PlanetId } from "@/western/types";
import { PointGlyph, SignGlyph } from "../Glyph";
import { MODALITY_LABEL_ZH, RECEPTION_KIND_ZH, formatDelta } from "./names";

function Name({ id }: { id: PlanetId }) {
  return (
    <span className="w-name">
      <PointGlyph id={id} />
      <span>{POINT_ZH[id]}</span>
    </span>
  );
}

function kinds(list: ReceptionKind[]): string {
  return list.map((k) => RECEPTION_KIND_ZH[k]).join("、");
}

function featureKey(feature: ChartFeature, index: number): string {
  switch (feature.kind) {
    case "mutualReception":
    case "sameDegree":
      return `${feature.kind}-${feature.a}-${feature.b}`;
    case "reception":
      return `${feature.kind}-${feature.received}-${feature.by}`;
    case "antiscia":
      return `${feature.kind}-${feature.contra ? "c" : "a"}-${feature.a}-${feature.b}`;
    default:
      return `${feature.kind}-${feature.id}-${index}`;
  }
}

function FeatureText({ feature }: { feature: ChartFeature }) {
  switch (feature.kind) {
    case "mutualReception":
      return (
        <>
          <Name id={feature.a} />
          <span className="muted">（{kinds(feature.atA)}）</span>
          <span>與</span>
          <Name id={feature.b} />
          <span className="muted">（{kinds(feature.atB)}）</span>
          <strong>{feature.aspect ? "互容接納" : "互容"}</strong>
          {feature.aspect ? <span className={`w-aspect-${feature.aspect}`}>{ASPECT_ZH[feature.aspect]}</span> : null}
        </>
      );
    case "reception":
      return (
        <>
          <Name id={feature.received} />
          <span>被</span>
          <Name id={feature.by} />
          <strong>接納</strong>
          <span className="muted">（{kinds(feature.dignities)}）</span>
          <span className={`w-aspect-${feature.aspect}`}>{ASPECT_ZH[feature.aspect]}</span>
        </>
      );
    case "antiscia":
      return (
        <>
          <Name id={feature.a} />
          <span>與</span>
          <Name id={feature.b} />
          <strong>成{feature.contra ? "反映點" : "映點"}</strong>
          <span className="muted">（{formatArc(feature.orb)}）</span>
        </>
      );
    case "criticalDegree":
      return (
        <>
          <Name id={feature.id} />
          <strong>位於緊要度數</strong>
          <span className="muted">
            （{formatArc(feature.degree)}，{MODALITY_LABEL_ZH[feature.modality]} {feature.critical}°）
          </span>
        </>
      );
    case "exaltationDegree":
      return (
        <>
          <Name id={feature.id} />
          <strong>處於星座曜升度數</strong>
          <span className="w-name">
            <SignGlyph sign={feature.sign} />
            <span>{SIGN_ZH[feature.sign]}</span>
            <span className="num">{feature.exaltDegree}°</span>
          </span>
          <span className="muted">（{formatDelta(feature.delta)}）</span>
        </>
      );
    case "sameDegree":
      return (
        <>
          <Name id={feature.a} />
          <Name id={feature.b} />
          <strong>同度</strong>
          <span className="muted">（{feature.degree}°）</span>
        </>
      );
  }
}

export function FeatureList({ features }: { features: ChartFeature[] }) {
  if (features.length === 0) {
    return <p className="muted">這張盤沒有互容、接納、映點、緊要度數、曜升度數或同度。</p>;
  }
  return (
    <div className="stack">
      <h3 className="ct-heading">互容、接納、緊要度數、映點等（埃及界）</h3>
      <ul className="ct-feature-list">
        {features.map((feature, index) => (
          <li key={featureKey(feature, index)}>
            <FeatureText feature={feature} />
          </li>
        ))}
      </ul>
      <p className="muted small">
        三分性採都洛西亞斯的晝、夜與共同三顆主星，不分晝夜一律計入；界用埃及界；面取迦勒底順序的十度。
        只有「十度」時不算接納，但仍會一起列出。落在自己廟宮的星不算被接納。
        映點與反映點的容許度為 2°，曜升度數為 1°。
      </p>
    </div>
  );
}
