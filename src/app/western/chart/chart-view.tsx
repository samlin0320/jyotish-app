// SPDX-License-Identifier: AGPL-3.0-only
// 西洋本命盤頁面。由上到下：檔案資料 → 圓盤（可切換成相位表）→ 右側十四個資料分頁。
// 分頁順序照參考站：特徵、行星、宮位、法達、小限、阿拉伯點、恆星、福點、精神點、映點、特殊度數、光線、中點，
// 最後再接上我們自己原本就有的「相位」清單。
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { Tabs } from "@/components/Tabs";
import { AspectGrid } from "@/components/western/AspectGrid";
import { SettingsForm } from "@/components/western/SettingsForm";
import { WheelSvg } from "@/components/western/WheelSvg";
import { FeatureList } from "@/components/western/chartTables/FeatureList";
import { RayPanel } from "@/components/western/chartTables/RayPanel";
import { ReleasingPanel } from "@/components/western/chartTables/ReleasingPanel";
import { SpecialDegreePanel } from "@/components/western/chartTables/SpecialDegreePanel";
import { AntisciaPanel } from "@/components/western/techniques/AntisciaPanel";
import { FirdariaPanel } from "@/components/western/techniques/FirdariaPanel";
import { FixedStarPanel } from "@/components/western/techniques/FixedStarPanel";
import { LotsTable } from "@/components/western/techniques/LotsTable";
import { MidpointPanel } from "@/components/western/techniques/MidpointPanel";
import { ProfectionPanel } from "@/components/western/techniques/ProfectionPanel";
import { useNow } from "@/components/western/techniques/useNow";
import { AspectTable, HouseTable, PlanetTable, PointCard } from "@/components/western/tables";
import { formatCoordinate, formatOffset, formatTime } from "@/lib/format";
import { useProfiles, type Profile } from "@/lib/storage";
import { computeWesternChart } from "@/western/chart";
import { starPositions } from "@/western/classical/fixedStars";
import { computeLots, type LotPositions } from "@/western/classical/lots";
import { firdariaPeriods } from "@/western/classical/timeLords";
import { ASPECT_POINTS, PLANETS } from "@/western/constants";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import { houseOfLongitude } from "@/western/houses";
import { ASPECT_ZH, HOUSE_SYSTEM_SHORT, POINT_ZH, WESTERN_WARNING_ZH } from "@/western/names";
import { settingsFromPrefs, useWesternPrefs, type WesternPrefs } from "@/western/prefs";
import { chartFeatures } from "@/western/tables/features";
import type { PlanetId, PointId, WesternChart } from "@/western/types";
// 這一頁重用了古典技法頁的面板，連它們的樣式一起帶進來（那個檔只有 t-* 規則與掛在 .w-root 上的自訂屬性）
import "@/app/western/techniques/techniques.css";

interface Computed {
  key: string;
  profileId: string;
  chart?: WesternChart;
  error?: string;
}

export function WesternChartView() {
  const params = useSearchParams();
  const profiles = useProfiles();
  const prefs = useWesternPrefs();
  const id = params.get("id");
  const profile = profiles?.find((p) => p.id === id) ?? null;
  const settingsKey = prefs ? JSON.stringify(settingsFromPrefs(prefs)) : null;
  const key = profile && settingsKey ? `${profile.id}:${profile.updatedAt}:${settingsKey}` : null;

  const [computed, setComputed] = useState<Computed | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!profile || !prefs || !key) return;
    let cancelled = false;
    loadWesternEphemeris()
      .then((eph) => {
        if (cancelled) return;
        setComputed({
          key,
          profileId: profile.id,
          chart: computeWesternChart(profile.birth, settingsFromPrefs(prefs), eph),
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setComputed({ key, profileId: profile.id, error: error instanceof Error ? error.message : String(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [profile, prefs, key, refresh]);

  if (profiles === null || prefs === null) return <p className="muted">讀取中…</p>;
  if (!profile) {
    return (
      <div className="stack">
        <h1>找不到這張命盤</h1>
        <p>這張命盤可能已經被刪除，或是存在另一台裝置上。命盤只存在建立它的那台裝置裡。</p>
        <Link className="button" href="/western">
          回到命盤清單
        </Link>
      </div>
    );
  }

  const current = computed && computed.key === key ? computed : null;
  // 設定改變後要重算。重算期間先留著同一張命盤的上一個結果，畫面與設定視窗才不會被換掉
  const ready = current ?? (computed?.chart && computed.profileId === profile.id ? computed : null);
  if (current?.error) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="error-box">計算時發生錯誤：{current.error}</p>
        <div className="row">
          <button type="button" className="button" onClick={() => setRefresh((n) => n + 1)}>
            再試一次
          </button>
          <Link className="button" href={`/new?id=${encodeURIComponent(profile.id)}&to=western`}>
            檢查出生資料
          </Link>
        </div>
      </div>
    );
  }
  if (!ready?.chart) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="muted" role="status">
          正在載入星曆並計算…
        </p>
      </div>
    );
  }

  return <ChartBody profile={profile} prefs={prefs} chart={ready.chart} />;
}

function ChartBody({ profile, prefs, chart }: { profile: Profile; prefs: WesternPrefs; chart: WesternChart }) {
  const [view, setView] = useState<"wheel" | "grid">("wheel");
  const [selected, setSelected] = useState<PointId | null>(null);
  const [tab, setTab] = useState("planets");
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 現在的時刻只在瀏覽器裡取，避免伺服器端與瀏覽器算出不同的畫面
  const now = useNow();

  const tzId = profile.birth.tzId;
  const [date, time] = profile.birth.localDateTime.split("T");
  const toggle = (id: PointId) => setSelected((cur) => (cur === id ? null : id));
  // 設定改變後，原本選取的點可能已經不在盤上（例如出生時間不明時沒有軸點）
  const selectedPoint = selected ? (chart.points.find((p) => p.id === selected) ?? null) : null;
  const houses = chart.houses;
  const day = chart.day;
  const isDayChart = chart.day.isDayChart ?? true;

  // 下面幾個衍生資料的算法與「古典技法」那一頁一致，沿用同一批既有函式
  const positionOf = useMemo(() => new Map(chart.points.map((p) => [p.id, p])), [chart]);

  const aspectPoints = useMemo(
    () =>
      ASPECT_POINTS.flatMap((id) => {
        const point = positionOf.get(id);
        return point === undefined ? [] : [{ id, longitude: point.longitude }];
      }),
    [positionOf],
  );

  // 特徵與光線用十顆行星；兩者都要用到每日速度來判定入相出相
  const planetPoints = useMemo(
    () =>
      PLANETS.flatMap((id: PlanetId) => {
        const point = positionOf.get(id);
        return point === undefined ? [] : [{ id, longitude: point.longitude, speed: point.speed }];
      }),
    [positionOf],
  );

  const features = useMemo(() => chartFeatures(planetPoints, chart.meta.orbs), [planetPoints, chart.meta.orbs]);

  const lotPositions: LotPositions | null = useMemo(() => {
    if (!houses) return null;
    const need = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const;
    const values: Partial<Record<(typeof need)[number], number>> = {};
    for (const id of need) {
      const point = positionOf.get(id);
      if (point === undefined) return null;
      values[id] = point.longitude;
    }
    return {
      asc: houses.ascendant,
      sun: values.sun ?? 0,
      moon: values.moon ?? 0,
      mercury: values.mercury ?? 0,
      venus: values.venus ?? 0,
      mars: values.mars ?? 0,
      jupiter: values.jupiter ?? 0,
      saturn: values.saturn ?? 0,
      // 背叛點要用到海王星；物質點、婚姻點、離婚點、危難點、死亡點要用到宮頭
      neptune: positionOf.get("neptune")?.longitude,
      cusps: houses.cusps.map((c) => c.longitude),
    };
  }, [houses, positionOf]);

  const lots = useMemo(() => {
    if (!lotPositions) return [];
    const cusps = houses?.cusps.map((c) => c.longitude) ?? null;
    return computeLots(lotPositions, isDayChart, cusps ? (lon) => houseOfLongitude(lon, cusps) : undefined);
  }, [lotPositions, houses, isDayChart]);

  const fortune = lots.find((lot) => lot.id === "fortune") ?? null;
  const spirit = lots.find((lot) => lot.id === "spirit") ?? null;

  const stars = useMemo(
    () => starPositions(chart.meta.julianDay, { obliquity: chart.meta.obliquity }),
    [chart.meta.julianDay, chart.meta.obliquity],
  );

  const firdaria = useMemo(() => firdariaPeriods(chart.meta.utc, isDayChart), [chart.meta.utc, isDayChart]);

  const needsTime = <p className="muted">這個技法需要出生時間（要用到上升點）。補上出生時間之後就會出現。</p>;
  const loadingNow = <p className="muted">讀取中…</p>;

  return (
    <div className="stack w-wide">
      <header className="stack">
        <div className="row">
          <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>{profile.label}</h1>
          <Link className="button compact" href={`/chart?id=${encodeURIComponent(profile.id)}`}>
            印度占星盤
          </Link>
          <Link className="button compact" href={`/new?id=${encodeURIComponent(profile.id)}&to=western`}>
            修改資料
          </Link>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          {date}
          {profile.birth.timePrecision === "unknown"
            ? "　時間不明"
            : ` ${time.slice(0, 5)}${profile.birth.timePrecision === "approx" ? "（大約）" : ""}`}
          　{profile.placeName || formatCoordinate(profile.birth.latitude, profile.birth.longitude)}　{tzId}（
          {formatOffset(chart.meta.utcOffsetMinutes)}）
        </p>
        <p className="w-kind-line" aria-label="盤種">
          <strong>本命盤</strong>
          <Link href={`/western/transit?id=${encodeURIComponent(profile.id)}`}>行運與推運</Link>
          <Link href={`/western/return?id=${encodeURIComponent(profile.id)}`}>返照盤</Link>
          <Link href={`/western/synastry?a=${encodeURIComponent(profile.id)}`}>合盤</Link>
          <Link href={`/western/techniques?id=${encodeURIComponent(profile.id)}`}>古典技法</Link>
        </p>
      </header>

      {chart.meta.warnings.length > 0 ? (
        <div className="notice" role="note" aria-label="這張盤需要留意的地方">
          <ul>
            {chart.meta.warnings.map((w) => (
              <li key={w}>{WESTERN_WARNING_ZH[w]}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="w-layout">
        <section className="stack w-wheel-col" aria-label="星盤圖">
          <div className="w-toolbar">
            <div className="w-chips">
              <span className="w-chip">{houses ? HOUSE_SYSTEM_SHORT[houses.used] : "無宮位"}</span>
              <span className="w-chip">回歸黃道</span>
              <span className="w-chip">{chart.meta.node === "mean" ? "平均交點" : "真實交點"}</span>
            </div>
            <button type="button" className="button compact" onClick={() => setSettingsOpen(true)}>
              排盤設定
            </button>
          </div>

          <div className="w-toolbar">
            <div className="segmented" role="group" aria-label="顯示方式">
              <button type="button" aria-pressed={view === "wheel"} onClick={() => setView("wheel")}>
                圓盤
              </button>
              <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}>
                相位表
              </button>
            </div>
            <dl className="w-day">
              <div>
                <dt>日出</dt>
                <dd>{day.sunrise !== null ? formatTime(day.sunrise, tzId) : "—"}</dd>
              </div>
              <div>
                <dt>日落</dt>
                <dd>{day.sunset !== null ? formatTime(day.sunset, tzId) : "—"}</dd>
              </div>
              <div>
                <dt>日主星</dt>
                <dd>{day.dayRuler ? POINT_ZH[day.dayRuler] : "—"}</dd>
              </div>
              <div>
                <dt>時主星</dt>
                <dd>{day.hourRuler ? POINT_ZH[day.hourRuler] : "—"}</dd>
              </div>
            </dl>
          </div>

          {view === "wheel" ? (
            <figure className="w-wheel-box">
              <WheelSvg
                chart={chart}
                title={`${profile.label}的西洋本命盤${
                  houses ? `，${HOUSE_SYSTEM_SHORT[houses.used]}宮位制，上升在左方` : "，出生時間不明，牡羊座 0 度在左方"
                }`}
                selected={selectedPoint?.id ?? null}
                onSelect={toggle}
                showDegrees={prefs.showDegrees}
              />
              <figcaption className="muted small">
                由外到內：星座與守護星、宮位、星體與相位線。點星體可以看它的位置與相位。
              </figcaption>
            </figure>
          ) : (
            <AspectGrid chart={chart} selected={selectedPoint?.id ?? null} onSelect={toggle} />
          )}

          <ul className="w-legend" aria-label="相位線的顏色">
            {(["conjunction", "opposition", "trine", "square", "sextile"] as const).map((t) => (
              <li key={t}>
                <span className={`w-legend-line w-aspect-${t}`} aria-hidden="true" />
                <span>{ASPECT_ZH[t]}</span>
                <span className="muted">{chart.meta.orbs[t]}°</span>
              </li>
            ))}
          </ul>

          {selectedPoint ? <PointCard chart={chart} point={selectedPoint} onClose={() => setSelected(null)} /> : null}
        </section>

        <section className="w-data-col" aria-label="星盤資料">
          <Tabs
            label="星盤資料"
            selected={tab}
            onSelect={setTab}
            tabs={[
              {
                id: "features",
                label: "特徵",
                focusablePanel: true,
                render: () => <FeatureList features={features} />,
              },
              {
                id: "planets",
                label: "行星",
                render: () => <PlanetTable chart={chart} selected={selectedPoint?.id ?? null} onSelect={toggle} />,
              },
              {
                id: "houses",
                label: "宮位",
                focusablePanel: true,
                render: () => <HouseTable chart={chart} onSelect={toggle} />,
              },
              {
                id: "firdaria",
                label: "法達",
                focusablePanel: true,
                render: () =>
                  now === null ? (
                    loadingNow
                  ) : (
                    <FirdariaPanel periods={firdaria} now={now} tzId={tzId} isDayChart={isDayChart} />
                  ),
              },
              {
                id: "profection",
                label: "小限",
                focusablePanel: true,
                render: () =>
                  !houses ? (
                    needsTime
                  ) : now === null ? (
                    loadingNow
                  ) : (
                    <ProfectionPanel
                      birthUtc={chart.meta.utc}
                      ascSign={Math.floor(houses.ascendant / 30) % 12}
                      now={now}
                      tzId={tzId}
                    />
                  ),
              },
              {
                id: "lots",
                label: "阿拉伯點",
                focusablePanel: true,
                render: () =>
                  lotPositions ? (
                    <LotsTable lots={lots} positions={lotPositions} isDayChart={isDayChart} />
                  ) : (
                    needsTime
                  ),
              },
              {
                id: "stars",
                label: "恆星",
                render: () => <FixedStarPanel positions={stars} points={aspectPoints} />,
              },
              {
                id: "fortune",
                label: "福點",
                focusablePanel: true,
                render: () =>
                  fortune ? (
                    <ReleasingPanel
                      label="福點"
                      longitude={fortune.longitude}
                      birthUtc={chart.meta.utc}
                      now={now}
                      tzId={tzId}
                    />
                  ) : (
                    needsTime
                  ),
              },
              {
                id: "spirit",
                label: "精神點",
                focusablePanel: true,
                render: () =>
                  spirit ? (
                    <ReleasingPanel
                      label="精神點"
                      longitude={spirit.longitude}
                      birthUtc={chart.meta.utc}
                      now={now}
                      tzId={tzId}
                    />
                  ) : (
                    needsTime
                  ),
              },
              {
                id: "antiscia",
                label: "映點",
                render: () => <AntisciaPanel points={aspectPoints} />,
              },
              {
                id: "specialDegrees",
                label: "特殊度數",
                focusablePanel: true,
                render: () => <SpecialDegreePanel points={planetPoints} />,
              },
              {
                id: "rays",
                label: "光線",
                focusablePanel: true,
                render: () => <RayPanel points={planetPoints} orbs={chart.meta.orbs} />,
              },
              {
                id: "midpoints",
                label: "中點",
                render: () => <MidpointPanel points={aspectPoints} />,
              },
              {
                id: "aspects",
                label: "相位",
                focusablePanel: true,
                render: () => <AspectTable chart={chart} selected={selectedPoint?.id ?? null} onSelect={toggle} />,
              },
            ]}
          />
        </section>
      </div>

      <p className="muted small">
        計算方式：回歸黃道・{houses ? `${HOUSE_SYSTEM_SHORT[houses.used]}宮位制` : "不計算宮位"}・
        {chart.meta.node === "mean" ? "平均交點" : "真實交點"}・莉莉絲取平均月亮遠地點・福點依晝夜換公式・星曆{" "}
        {chart.meta.ephemeris} {chart.meta.ephemerisVersion}・計算核心 {chart.meta.engineVersion}。
        度數無條件捨去到分。這一版不含凱龍與小行星。內容僅供文化學習與自我探索參考，不是專業建議。
      </p>

      <Modal open={settingsOpen} title="排盤設定" onClose={() => setSettingsOpen(false)}>
        <SettingsForm prefs={prefs} />
      </Modal>
    </div>
  );
}
