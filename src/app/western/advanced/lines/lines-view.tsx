// SPDX-License-Identifier: AGPL-3.0-only
// 地點占星（astrocartography）頁面：每顆星的天頂、天底、上升、下降線，
// 以及「某個地點附近有哪些線」。
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Tabs } from "@/components/Tabs";
import { WorldLinesSvg } from "@/components/western/advanced/WorldLinesSvg";
import { LINE_KIND_ZH } from "@/components/western/advanced/names";
import { ChartContextNotice, useChartContext } from "@/components/western/advanced/useChartContext";
import type { Profile } from "@/lib/storage";
import {
  DEFAULT_NEAR_DEGREES,
  MAX_NEAR_DEGREES,
  astroLines,
  greenwichSiderealTime,
  linesNear,
  meridianLongitude,
  toEquatorial,
  type BodyEquatorial,
} from "@/western/advanced/astrocartography";
import { localSiderealTimeFromMc } from "@/western/advanced/localSpace";
import { computeWesternChart } from "@/western/chart";
import { PLANETS } from "@/western/constants";
import type { WesternEphemeris } from "@/western/ephemeris";
import { POINT_ZH } from "@/western/names";
import type { PlanetId, WesternSettings } from "@/western/types";

/** 經緯度寫成「東經 120.67°」這種話 */
function formatLongitude(longitude: number): string {
  const dir = longitude < 0 ? "西經" : "東經";
  return `${dir} ${Math.abs(longitude).toFixed(2)}°`;
}
function formatLatitude(latitude: number): string {
  const dir = latitude < 0 ? "南緯" : "北緯";
  return `${dir} ${Math.abs(latitude).toFixed(2)}°`;
}

export function LinesView() {
  const context = useChartContext();
  if (context.status !== "ready") return <ChartContextNotice context={context} />;
  return <LinesBody profile={context.profile} settings={context.settings} eph={context.eph} />;
}

function LinesBody({
  profile,
  settings,
  eph,
}: {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
}) {
  const [tab, setTab] = useState("map");
  const [selected, setSelected] = useState<PlanetId | null>(null);
  const [latitude, setLatitude] = useState(profile.birth.latitude);
  const [longitude, setLongitude] = useState(profile.birth.longitude);
  const [range, setRange] = useState(DEFAULT_NEAR_DEGREES);

  const settingsKey = JSON.stringify(settings);
  const result = useMemo(() => {
    try {
      const chart = computeWesternChart(profile.birth, settings, eph);
      if (!chart.houses) return { error: "出生時間不明，算不出地點占星的線。這一項需要準確的出生時刻。" };
      const obliquity = chart.meta.obliquity;
      const lst = localSiderealTimeFromMc(chart.houses.mc, obliquity);
      const gmst = greenwichSiderealTime(lst, profile.birth.longitude);
      const bodies: BodyEquatorial[] = PLANETS.map((id) => {
        const p = chart.points.find((x) => x.id === id)!;
        return toEquatorial(id, p.longitude, p.latitude, obliquity);
      });
      return { chart, gmst, bodies, lines: astroLines(bodies, gmst) };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // settingsKey 代表 settings 的內容；settings 每次 render 都是新物件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph]);

  if ("error" in result && result.error) {
    return (
      <main className="a-root container stack">
        <div className="a-head">
          <h1>地點占星</h1>
          <Link className="button" href={`/western/chart?id=${profile.id}`}>
            回到本命盤
          </Link>
        </div>
        <p className="error-box">{result.error}</p>
      </main>
    );
  }

  const { bodies, lines, gmst } = result as {
    bodies: BodyEquatorial[];
    lines: ReturnType<typeof astroLines>;
    gmst: number;
  };
  const near = linesNear({ latitude, longitude }, bodies, gmst, range);
  const shown = selected ? lines.filter((l) => l.planet === selected) : lines;

  return (
    <main className="a-root container stack">
      <div className="a-head">
        <h1>地點占星</h1>
        <Link className="button" href={`/western/chart?id=${profile.id}`}>
          回到本命盤
        </Link>
      </div>
      <p className="a-sub">
        {profile.label}　{profile.placeName}　天頂／天底／上升／下降線
      </p>

      <p className="a-note">
        地點占星問的是「出生當下，在地球上哪些地方看到某顆星正好在天頂、天底、東方地平線或西方地平線」。
        天頂線與天底線是兩條經線；上升線與下降線是會隨緯度彎曲的曲線。
        <strong>這一頁的圖沒有海岸線</strong>——畫海岸線要用第三方的地圖資料，這個專案不取用外部地圖服務、
        也不複製別人的圖檔，所以只畫經緯網格。要知道哪條線經過哪個城市，請用下面的「這個地點附近的線」，
        輸入經緯度就會列出來。
      </p>

      <div className="a-planets" role="group" aria-label="只看一顆星的線">
        <button type="button" className="a-planet" aria-pressed={selected === null} onClick={() => setSelected(null)}>
          全部
        </button>
        {PLANETS.map((id) => (
          <button
            key={id}
            type="button"
            className="a-planet"
            aria-pressed={id === selected}
            onClick={() => setSelected((prev) => (prev === id ? null : id))}
          >
            {POINT_ZH[id]}
          </button>
        ))}
      </div>

      <Tabs
        label="地點占星的檢視方式"
        selected={tab}
        onSelect={setTab}
        tabs={[
          {
            id: "map",
            label: "線圖",
            focusablePanel: true,
            render: () => (
              <div className="stack">
                <div className="a-mapwrap">
                  <WorldLinesSvg
                    lines={shown}
                    title={`${profile.label} 的地點占星線圖`}
                    birthplace={{ latitude: profile.birth.latitude, longitude: profile.birth.longitude }}
                    query={{ latitude, longitude }}
                    selected={selected}
                    onSelect={(planet) => setSelected((prev) => (prev === planet ? null : planet))}
                  />
                </div>
                <p className="muted">
                  實線是天頂線與天底線（經線），虛線是上升線與下降線。
                  網格每 30 度一條，另外畫出赤道、南北回歸線與極圈。
                </p>
              </div>
            ),
          },
          {
            id: "meridians",
            label: "天頂線與天底線",
            focusablePanel: true,
            render: () => (
              <div className="a-wrap">
                <table className="a-table">
                  <thead>
                    <tr>
                      <th scope="col">星</th>
                      <th scope="col">天頂線</th>
                      <th scope="col">天底線</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bodies.map((body) => (
                      <tr key={body.planet} className={body.planet === selected ? "selected" : undefined}>
                        <th scope="row">{POINT_ZH[body.planet]}</th>
                        <td className="a-num">{formatLongitude(meridianLongitude(body.rightAscension, gmst))}</td>
                        <td className="a-num">{formatLongitude(meridianLongitude(body.rightAscension, gmst, true))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ),
          },
          {
            id: "near",
            label: `附近的線 ${near.length}`,
            focusablePanel: true,
            render: () => (
              <div className="stack">
                <div className="a-form">
                  <label>
                    <span>緯度（北為正）</span>
                    <input
                      type="number"
                      value={latitude}
                      min={-89.9}
                      max={89.9}
                      step={0.0001}
                      onChange={(e) => setLatitude(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    <span>經度（東為正）</span>
                    <input
                      type="number"
                      value={longitude}
                      min={-180}
                      max={180}
                      step={0.0001}
                      onChange={(e) => setLongitude(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    <span>範圍（度）</span>
                    <input
                      type="number"
                      value={range}
                      min={1}
                      max={MAX_NEAR_DEGREES}
                      step={1}
                      onChange={(e) => setRange(Math.min(MAX_NEAR_DEGREES, Math.max(1, Number(e.target.value))))}
                    />
                  </label>
                </div>
                <p className="muted">
                  目前查的是 {formatLatitude(latitude)}　{formatLongitude(longitude)}。
                  距離是沿著緯圈量的東西向度數（已乘上 cos 緯度），不是大圓距離。
                </p>
                {near.length === 0 ? (
                  <p className="muted">這個範圍內沒有線。把範圍調大一點再看看。</p>
                ) : (
                  <div className="a-wrap">
                    <table className="a-table">
                      <thead>
                        <tr>
                          <th scope="col">星</th>
                          <th scope="col">線</th>
                          <th scope="col">線的經度</th>
                          <th scope="col">距離</th>
                        </tr>
                      </thead>
                      <tbody>
                        {near.map((hit) => (
                          <tr key={`${hit.planet}-${hit.kind}`}>
                            <th scope="row">{POINT_ZH[hit.planet]}</th>
                            <td>{LINE_KIND_ZH[hit.kind]}</td>
                            <td className="a-num">{formatLongitude(hit.longitude)}</td>
                            <td className="a-num">{hit.distance.toFixed(2)}°</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />
    </main>
  );
}
