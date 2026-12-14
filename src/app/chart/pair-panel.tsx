// SPDX-License-Identifier: AGPL-3.0-only
// 需要第二個人的盤種：對比（雙圈盤，外圈是對方的本命盤）、組合（各星取中點）、時空（出生時間與地點取中點）。
// 第二個人從這台裝置上已存的命盤裡選。
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChartSvg } from "@/components/ChartSvg";
import { computeChart } from "@/core/chart";
import type { MomentGraha, MomentPoint } from "@/core/moment";
import { compositeChart, davisonChart, type RelationFacts } from "@/core/relationship";
import type { ChartFacts, GrahaPosition } from "@/core/types";
import { houseFrom } from "@/core/zodiac";
import { buildChartModel, buildMomentItems, buildVargaOuterItems, charaKarakas } from "@/lib/chartItems";
import { loadEphemeris } from "@/lib/ephemerisClient";
import { formatCoordinate, formatDateTime } from "@/lib/format";
import { RASHI_ZH } from "@/lib/names";
import { useProfiles, type ChartStyle, type Prefs, type Profile, type TermDisplay } from "@/lib/storage";
import { Glyph, nakshatraName, signDegree } from "./extra/shared";
import type { OuterChart } from "./outer-chart";

export type PairMode = "compare" | "composite" | "davison";

export const PAIR_NAME: Record<PairMode, string> = { compare: "對比", composite: "組合", davison: "時空" };

/** 切換三個分頁時記住上次選的對象（重新整理頁面後會重選） */
let rememberedPartner: string | null = null;

interface Result {
  key: string;
  partner?: ChartFacts;
  davison?: RelationFacts;
  error?: string;
}

function PositionTable({
  caption,
  head,
  lagna,
  grahas,
  refRashi,
  houseLabel,
  karakas,
  term,
}: {
  caption: string;
  head: string;
  lagna: MomentPoint | null;
  grahas: (MomentGraha | GrahaPosition)[];
  refRashi: number;
  houseLabel: string;
  karakas?: Partial<Record<string, string>>;
  term: TermDisplay;
}) {
  return (
    <div className="table-wrap data-table">
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{head}</th>
            <th scope="col">黃道經度</th>
            <th scope="col">速度</th>
            <th scope="col">{houseLabel}</th>
            <th scope="col">星宿</th>
            <th scope="col">pada</th>
            {karakas ? <th scope="col">指標</th> : null}
          </tr>
        </thead>
        <tbody>
          {lagna ? (
            <tr>
              <th scope="row">
                <span className="glyph asc">{term === "abbr" ? "As" : "Asc"}</span>
              </th>
              <td className="num">{signDegree(lagna.rashi, lagna.degree, term)}</td>
              <td>順</td>
              <td className="num">{houseFrom(refRashi, lagna.rashi)}宮</td>
              <td>{nakshatraName(lagna.nakshatra.index, term)}</td>
              <td className="num">{lagna.nakshatra.pada}</td>
              {karakas ? <td /> : null}
            </tr>
          ) : null}
          {grahas.map((g) => (
            <tr key={g.id}>
              <th scope="row">
                <Glyph id={g.id} withName />
              </th>
              <td className="num">{signDegree(g.rashi, g.degree, term)}</td>
              <td>{g.retrograde ? "逆" : "順"}</td>
              <td className="num">{houseFrom(refRashi, g.rashi)}宮</td>
              <td>{nakshatraName(g.nakshatra.index, term)}</td>
              <td className="num">{g.nakshatra.pada}</td>
              {karakas ? <td>{karakas[g.id] ?? ""}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PairPanel({
  chart,
  profile,
  mode,
  chartStyle,
  prefs,
  firstHouse,
  onOuter,
}: {
  chart: ChartFacts;
  profile: Profile;
  mode: PairMode;
  chartStyle: ChartStyle;
  prefs: Prefs;
  /** 轉宮：以第幾宮當作第一宮 */
  firstHouse: number;
  /** 對比盤的外盤（另一個人）算好時通知；組合盤與時空盤沒有外盤，通知 null */
  onOuter?: (outer: OuterChart | null) => void;
}) {
  const profiles = useProfiles();
  const others = (profiles ?? []).filter((p) => p.id !== profile.id);
  const [partnerId, setPartnerId] = useState<string | null>(rememberedPartner);
  const partner = others.find((p) => p.id === partnerId) ?? others[0] ?? null;
  const [result, setResult] = useState<Result | null>(null);

  const { ayanamsa, customAyanamsa, node, dashaYearDays, positions, zodiac } = chart.meta;
  const key = partner ? `${partner.id}:${partner.updatedAt}:${chart.meta.utc}:${ayanamsa}:${customAyanamsa ?? ""}:${node}:${positions}:${zodiac}` : null;
  const selfBirth = profile.birth;

  useEffect(() => {
    if (!partner || !key) return;
    let cancelled = false;
    loadEphemeris()
      .then((eph) => {
        if (cancelled) return;
        const other = computeChart(partner.birth, { ayanamsa, customAyanamsa, node, dashaYearDays, positions, zodiac }, eph);
        const davison = davisonChart(
          {
            utc: chart.meta.utc,
            latitude: selfBirth.latitude,
            longitude: selfBirth.longitude,
            timeKnown: selfBirth.timePrecision !== "unknown",
          },
          {
            utc: other.meta.utc,
            latitude: partner.birth.latitude,
            longitude: partner.birth.longitude,
            timeKnown: partner.birth.timePrecision !== "unknown",
          },
          { ayanamsa, customAyanamsa, node, positions, zodiac },
          eph,
        );
        setResult({ key, partner: other, davison });
      })
      .catch((error: unknown) => {
        if (!cancelled) setResult({ key, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [partner, key, chart.meta.utc, ayanamsa, customAyanamsa, node, dashaYearDays, positions, zodiac, selfBirth]);

  const partnerChart = result && result.key === key ? result.partner : undefined;
  useEffect(() => {
    if (!onOuter) return;
    onOuter(mode === "compare" && partner && partnerChart ? { chart: partnerChart, profile: partner, label: partner.label } : null);
  }, [onOuter, mode, partner, partnerChart]);

  const name = PAIR_NAME[mode];
  if (profiles === null) return <p className="muted">讀取中…</p>;
  if (!partner) {
    return (
      <div className="notice stack" role="note">
        <p style={{ margin: 0 }}>
          「{name}」需要第二個人的命盤。這台裝置上目前只有這一張命盤，請先再新增一張，回到這裡就可以選。
        </p>
        <div className="row">
          <Link className="button compact" href="/new">
            新增命盤
          </Link>
        </div>
      </div>
    );
  }

  const term = prefs.termDisplay;
  const karakaOptions = { scheme: prefs.karakaScheme, rahu: prefs.rahuKaraka };
  const ready = result && result.key === key ? result : null;
  const picker = (
    <div className="row">
      <label className="pill">
        對象：
        <select
          value={partner.id}
          onChange={(e) => {
            rememberedPartner = e.target.value;
            setPartnerId(e.target.value);
          }}
        >
          {others.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <span className="muted small">
        {partner.birth.localDateTime.replace("T", " ")}
        {partner.birth.timePrecision === "unknown" ? "（時間不明）" : ""}　{partner.placeName}
      </span>
    </div>
  );

  if (ready?.error) {
    return (
      <div className="stack">
        {picker}
        <p className="error-box">計算時發生錯誤：{ready.error}</p>
      </div>
    );
  }
  if (!ready?.partner || !ready.davison) {
    return (
      <div className="stack">
        {picker}
        <p className="muted">計算中…</p>
      </div>
    );
  }
  const other = ready.partner;

  if (mode === "compare") {
    const model = buildChartModel(chart, "d1", term, firstHouse, karakaOptions);
    const innerItems = model.items.map((item) => ({ ...item, sub: undefined, sup: undefined, selectable: false }));
    const refRashi = chart.lagna?.rashi ?? chart.grahas.find((g) => g.id === "moon")!.rashi;
    return (
      <div className="stack">
        {picker}
        <figure className="chart-box" style={{ marginBlock: 0 }}>
          <ChartSvg
            chartStyle={chartStyle}
            refRashi={model.refRashi}
            items={innerItems}
            outerItems={buildVargaOuterItems(other, 1, term, partner.label)}
            termDisplay={term}
            title={`對比盤：內盤是${profile.label}，外圈是${partner.label}，第一宮為${RASHI_ZH[model.refRashi]}`}
            centerLabel="對比"
            elementTint={prefs.elementTint}
          />
        </figure>
        <p className="muted small" style={{ margin: 0 }}>
          <span className="dual-tag">內盤</span> {profile.label}　<span className="dual-tag">外盤</span> {partner.label}
        </p>
        <PositionTable
          caption={`外盤（${partner.label}）各星的位置，以及落在${profile.label}的第幾宮`}
          head="外盤"
          lagna={other.lagna}
          grahas={other.grahas}
          refRashi={refRashi}
          houseLabel="內盤宮位"
          term={term}
        />
        <p className="muted small">
          外圈是對方本命盤的上升與九曜，放在內盤相同星座的外側，可以看對方的星落在自己的第幾宮。
          {chart.lagna ? "" : "出生時間不明，內盤宮位從本命月亮的星座起算。"}
        </p>
      </div>
    );
  }

  const facts = mode === "composite" ? compositeChart(chart, other) : ready.davison;
  const moonRashi = facts.grahas.find((g) => g.id === "moon")!.rashi;
  const baseRashi = facts.lagna?.rashi ?? moonRashi;
  const refRashi = (baseRashi + firstHouse - 1) % 12;
  const karakas = charaKarakas(facts.grahas as unknown as GrahaPosition[], karakaOptions);
  const items = buildMomentItems(facts, term, name, prefs.chartKarakas ? karakas : {}).map((item) => ({
    ...item,
    sub: prefs.chartDegrees ? item.sub : undefined,
  }));
  return (
    <div className="stack">
      {picker}
      <figure className="chart-box" style={{ marginBlock: 0 }}>
        <ChartSvg
          chartStyle={chartStyle}
          refRashi={refRashi}
          items={items}
          termDisplay={term}
          title={`${name}盤：${profile.label}與${partner.label}，第一宮為${RASHI_ZH[refRashi]}`}
          centerLabel={name}
          detail={prefs.chartDegrees || prefs.chartKarakas}
          elementTint={prefs.elementTint}
        />
      </figure>
      {mode === "davison" && facts.utc !== undefined ? (
        <p className="muted small" style={{ margin: 0 }}>
          中點時刻 {formatDateTime(facts.utc, profile.birth.tzId)}（{profile.label}出生地的時區）　中點地點{" "}
          {formatCoordinate(facts.latitude ?? 0, facts.longitude ?? 0)}
        </p>
      ) : null}
      <PositionTable
        caption={`${name}盤各星的位置`}
        head="行星"
        lagna={facts.lagna}
        grahas={facts.grahas}
        refRashi={baseRashi}
        houseLabel="宮位"
        karakas={karakas}
        term={term}
      />
      <p className="muted small">
        {mode === "composite"
          ? "組合盤：上升與每一顆星各取兩人位置的中點（走較短的那一段弧），計都固定在羅睺的正對面，再用整宮制排宮位。"
          : "時空盤：取兩人出生時刻的中點與出生地經緯度的中點，在那一刻、那個地點照一般方式起盤。"}
        {facts.lagna ? "" : "有一方出生時間不明，沒有上升，宮位改從月亮的星座起算。"}
      </p>
    </div>
  );
}
