// SPDX-License-Identifier: AGPL-3.0-only
// 古典技法與特殊點頁面：尊貴分數、阿拉伯點、恆星、映點、中點、法達、小限。
// 只呈現計算結果與欄位說明，不做吉凶判語。
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Tabs } from "@/components/Tabs";
import { KindTabs } from "@/components/western/kinds/KindTabs";
import { AntisciaPanel } from "@/components/western/techniques/AntisciaPanel";
import { DignityTable } from "@/components/western/techniques/DignityTable";
import { FirdariaPanel } from "@/components/western/techniques/FirdariaPanel";
import { FixedStarPanel } from "@/components/western/techniques/FixedStarPanel";
import { LotsTable } from "@/components/western/techniques/LotsTable";
import { MidpointPanel } from "@/components/western/techniques/MidpointPanel";
import { ProfectionPanel } from "@/components/western/techniques/ProfectionPanel";
import { useNow } from "@/components/western/techniques/useNow";
import { formatCoordinate, formatOffset } from "@/lib/format";
import { useProfiles, type Profile } from "@/lib/storage";
import { computeWesternChart } from "@/western/chart";
import { dignityRows } from "@/western/classical/dignities";
import { starPositions } from "@/western/classical/fixedStars";
import { computeLots, type LotPositions } from "@/western/classical/lots";
import { firdariaPeriods } from "@/western/classical/timeLords";
import { ASPECT_POINTS, PLANETS } from "@/western/constants";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import { houseOfLongitude } from "@/western/houses";
import { chartKindOfTechniqueTab, techniqueTabFromQuery, type TechniqueTabId } from "@/western/kinds/techniqueTabs";
import { WESTERN_WARNING_ZH } from "@/western/names";
import { settingsFromPrefs, useWesternPrefs } from "@/western/prefs";
import type { PlanetId, WesternChart } from "@/western/types";

interface Computed {
  key: string;
  profileId: string;
  chart?: WesternChart;
  error?: string;
}

export function TechniquesView() {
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
  const ready = current ?? (computed?.chart && computed.profileId === profile.id ? computed : null);
  if (current?.error) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="error-box">計算時發生錯誤：{current.error}</p>
        <button type="button" className="button" onClick={() => setRefresh((n) => n + 1)}>
          再試一次
        </button>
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

  return <TechniquesBody profile={profile} chart={ready.chart} />;
}

function TechniquesBody({ profile, chart }: { profile: Profile; chart: WesternChart }) {
  // 盤種列的法達、小限連結用 ?tab= 指定分頁。自己點的分頁只在網址沒變的期間有效：
  // 從法達再點盤種列的小限時網址變了，就跟著網址走
  const wanted = useSearchParams().get("tab");
  const [picked, setPicked] = useState<{ query: string | null; tab: TechniqueTabId } | null>(null);
  const tab = picked && picked.query === wanted ? picked.tab : techniqueTabFromQuery(wanted);
  const setTab = (next: string) => setPicked({ query: wanted, tab: techniqueTabFromQuery(next) });
  // 現在的時刻只在瀏覽器裡取，避免伺服器端與瀏覽器算出不同的畫面
  const now = useNow();

  const tzId = profile.birth.tzId;
  const [date, time] = profile.birth.localDateTime.split("T");
  const houses = chart.houses;
  const sectKnown = chart.day.isDayChart !== null;
  const isDayChart = chart.day.isDayChart ?? true;

  const longitudeOf = useMemo(() => {
    const map = new Map(chart.points.map((p) => [p.id, p.longitude]));
    return map;
  }, [chart]);

  const aspectPoints = useMemo(
    () =>
      ASPECT_POINTS.flatMap((id) => {
        const longitude = longitudeOf.get(id);
        return longitude === undefined ? [] : [{ id, longitude }];
      }),
    [longitudeOf],
  );

  const dignities = useMemo(
    () =>
      dignityRows(
        PLANETS.flatMap((id: PlanetId) => {
          const longitude = longitudeOf.get(id);
          return longitude === undefined ? [] : [{ id, longitude }];
        }),
        isDayChart,
      ),
    [longitudeOf, isDayChart],
  );

  const lotPositions: LotPositions | null = useMemo(() => {
    if (!houses) return null;
    const need = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const;
    const values: Partial<Record<(typeof need)[number], number>> = {};
    for (const id of need) {
      const longitude = longitudeOf.get(id);
      if (longitude === undefined) return null;
      values[id] = longitude;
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
      neptune: longitudeOf.get("neptune"),
      cusps: houses.cusps.map((c) => c.longitude),
    };
  }, [houses, longitudeOf]);

  const lots = useMemo(() => {
    if (!lotPositions) return [];
    const cusps = houses?.cusps.map((c) => c.longitude) ?? null;
    return computeLots(lotPositions, isDayChart, cusps ? (lon) => houseOfLongitude(lon, cusps) : undefined);
  }, [lotPositions, houses, isDayChart]);

  const stars = useMemo(
    () => starPositions(chart.meta.julianDay, { obliquity: chart.meta.obliquity }),
    [chart.meta.julianDay, chart.meta.obliquity],
  );

  const firdaria = useMemo(() => firdariaPeriods(chart.meta.utc, isDayChart), [chart.meta.utc, isDayChart]);

  const needsTime = (
    <p className="muted">
      這個技法需要出生時間（要用到上升點）。補上出生時間之後就會出現。
    </p>
  );

  return (
    <div className="stack w-wide">
      <header className="stack">
        <div className="row">
          <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>{profile.label}</h1>
          <Link className="button compact" href={`/western/chart?id=${encodeURIComponent(profile.id)}`}>
            本命盤
          </Link>
          <Link className="button compact" href={`/chart?id=${encodeURIComponent(profile.id)}`}>
            印度占星盤
          </Link>
          <Link className="button compact" href={`/new?id=${encodeURIComponent(profile.id)}`}>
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
          <strong>古典技法與特殊點</strong>
          <span className="muted small">
            {sectHint(sectKnown, isDayChart)}　排盤設定沿用本命盤那一頁（回歸黃道、
            {chart.houses ? chart.houses.used : "無宮位"}）。
          </span>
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

      <KindTabs current={chartKindOfTechniqueTab(tab)} profileId={profile.id} />

      <Tabs
        label="古典技法"
        selected={tab}
        onSelect={setTab}
        tabs={[
          {
            id: "dignities",
            label: "尊貴分數",
            focusablePanel: true,
            render: () => <DignityTable rows={dignities} isDayChart={isDayChart} />,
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
            id: "antiscia",
            label: "映點",
            render: () => <AntisciaPanel points={aspectPoints} />,
          },
          {
            id: "midpoints",
            label: "中點",
            render: () => <MidpointPanel points={aspectPoints} />,
          },
          {
            id: "firdaria",
            label: "法達",
            focusablePanel: true,
            render: () =>
              now === null ? (
                <p className="muted">讀取中…</p>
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
                <p className="muted">讀取中…</p>
              ) : (
                <ProfectionPanel
                  birthUtc={chart.meta.utc}
                  ascSign={Math.floor(houses.ascendant / 30) % 12}
                  now={now}
                  tzId={tzId}
                />
              ),
          },
        ]}
      />
    </div>
  );
}

function sectHint(sectKnown: boolean, isDayChart: boolean): string {
  if (!sectKnown) return "出生時間不明，晝夜無法判定，以下一律以日生盤計算。";
  return isDayChart ? "日生盤（太陽在地平線上）。" : "夜生盤（太陽在地平線下）。";
}
