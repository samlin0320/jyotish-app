// SPDX-License-Identifier: AGPL-3.0-only
// 地平占星（local space）頁面：出生當下每顆星在天空中的方位與高度，以及方位之間的相位。
// 只做「方位羅盤」這一半；參考來源另有「方位地圖」，那需要世界地圖，見幸運之城那一頁。
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AspectList } from "@/components/western/advanced/AspectList";
import { CompassSvg } from "@/components/western/advanced/CompassSvg";
import { ChartContextNotice, useChartContext } from "@/components/western/advanced/useChartContext";
import type { Profile } from "@/lib/storage";
import {
  DEFAULT_AZIMUTH_ORB,
  MAX_AZIMUTH_ORB,
  MIN_AZIMUTH_ORB,
  azimuthAspects,
  compassName,
  localSiderealTimeFromMc,
  localSpacePositions,
} from "@/western/advanced/localSpace";
import { computeWesternChart } from "@/western/chart";
import type { WesternEphemeris } from "@/western/ephemeris";
import { POINT_ZH, formatArc, formatZodiac } from "@/western/names";
import type { PointId, WesternSettings } from "@/western/types";

/** 羅盤上不畫的點：下降與天底的方位與上升、天頂相差 180°，線會重疊 */
const HIDDEN: PointId[] = ["dsc", "ic"];

export function LocalSpaceView() {
  const context = useChartContext();
  if (context.status !== "ready") return <ChartContextNotice context={context} />;
  return <LocalSpaceBody profile={context.profile} settings={context.settings} eph={context.eph} />;
}

function LocalSpaceBody({
  profile,
  settings,
  eph,
}: {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
}) {
  const [orb, setOrb] = useState(DEFAULT_AZIMUTH_ORB);
  const [relocate, setRelocate] = useState(false);
  const [latitude, setLatitude] = useState(profile.birth.latitude);
  const [longitude, setLongitude] = useState(profile.birth.longitude);
  const [selected, setSelected] = useState<PointId | null>(null);

  const settingsKey = JSON.stringify(settings);
  const place = relocate
    ? { latitude, longitude }
    : { latitude: profile.birth.latitude, longitude: profile.birth.longitude };

  const result = useMemo(() => {
    try {
      const chart = computeWesternChart(profile.birth, settings, eph);
      if (!chart.houses) return { error: "出生時間不明，算不出方位。地平占星需要準確的出生時刻。" };
      const obliquity = chart.meta.obliquity;
      // 換地點時用該地點的天頂重算地方恆星時：恆星時只隨觀測地經度改變，時刻是同一個
      const houses = eph.houses(chart.meta.julianDay, place.latitude, place.longitude, chart.houses.used);
      const lst = localSiderealTimeFromMc(houses.mc, obliquity);
      const inputs = chart.points
        .filter((p) => !HIDDEN.includes(p.id))
        .map((p) => ({ id: p.id, longitude: p.longitude, latitude: p.latitude }));
      return { chart, positions: localSpacePositions(inputs, lst, place.latitude, obliquity), lst };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // settingsKey 代表 settings 的內容；settings 每次 render 都是新物件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph, place.latitude, place.longitude]);

  if ("error" in result && result.error) {
    return (
      <main className="a-root container stack">
        <div className="a-head">
          <h1>地平占星</h1>
          <Link className="button" href={`/western/chart?id=${profile.id}`}>
            回到本命盤
          </Link>
        </div>
        <p className="error-box">{result.error}</p>
      </main>
    );
  }
  const positions = result.positions!;
  const aspects = azimuthAspects(positions, orb);

  return (
    <main className="a-root container stack">
      <div className="a-head">
        <h1>地平占星</h1>
        <Link className="button" href={`/western/chart?id=${profile.id}`}>
          回到本命盤
        </Link>
      </div>
      <p className="a-sub">
        {profile.label}　{relocate ? "自訂地點" : profile.placeName}　方位羅盤
      </p>

      <p className="a-note">
        地平占星看的不是黃道上的度數，而是出生當下<strong>站在地上往哪個方向看會看到這顆星</strong>：
        方位角以正北為 0°、向東增加，地平高度為正表示當時在地平線上。
        羅盤上的虛線符號表示那顆星當時在地平線下。
        這一頁只做方位羅盤；把方位線畫到世界地圖上的那一半需要地圖，放在幸運之城那一頁。
      </p>

      <div className="a-form">
        <label>
          <span>容許度（度）</span>
          <input
            type="number"
            value={orb}
            min={MIN_AZIMUTH_ORB}
            max={MAX_AZIMUTH_ORB}
            step={1}
            onChange={(e) => setOrb(Math.min(MAX_AZIMUTH_ORB, Math.max(MIN_AZIMUTH_ORB, Number(e.target.value))))}
          />
        </label>
        <label className="a-check">
          <input type="checkbox" checked={relocate} onChange={(e) => setRelocate(e.target.checked)} />
          <span>改用其他地點（例如現居地）</span>
        </label>
        {relocate ? (
          <>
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
          </>
        ) : null}
      </div>

      <div className="a-wheel">
        <CompassSvg
          points={positions}
          title={`${profile.label} 的方位羅盤`}
          selected={selected}
          onSelect={(id) => setSelected((prev) => (prev === id ? null : id))}
        />
      </div>

      <h2>各點的方位</h2>
      <div className="a-wrap">
        <table className="a-table">
          <thead>
            <tr>
              <th scope="col">點</th>
              <th scope="col">方位</th>
              <th scope="col">方位角</th>
              <th scope="col">地平高度</th>
              <th scope="col">黃經</th>
            </tr>
          </thead>
          <tbody>
            {positions.map((p) => (
              <tr key={p.id} className={p.id === selected ? "selected" : undefined}>
                <th scope="row">{POINT_ZH[p.id]}</th>
                <td>{compassName(p.azimuth)}</td>
                <td className="a-num">{formatArc(p.azimuth)}</td>
                <td className="a-num">
                  {p.altitude >= 0 ? "地平上 " : "地平下 "}
                  {formatArc(Math.abs(p.altitude))}
                </td>
                <td>{formatZodiac(p.longitude)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>方位之間的相位</h2>
      <AspectList
        aspects={aspects}
        caption="各點方位角之間的相位"
        showPhase={false}
        selected={selected}
        onSelect={(id) => setSelected((prev) => (prev === id ? null : id))}
      />
    </main>
  );
}
