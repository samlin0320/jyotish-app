// SPDX-License-Identifier: AGPL-3.0-only
// 西洋本命盤頁面。由上到下：檔案資料 → 圓盤（可切換成相位表）→ 資料表格（行星、宮位、相位）。
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { Tabs } from "@/components/Tabs";
import { AspectGrid } from "@/components/western/AspectGrid";
import { SettingsForm } from "@/components/western/SettingsForm";
import { WheelSvg } from "@/components/western/WheelSvg";
import { AspectTable, HouseTable, PlanetTable, PointCard } from "@/components/western/tables";
import { formatCoordinate, formatOffset, formatTime } from "@/lib/format";
import { useProfiles, type Profile } from "@/lib/storage";
import { computeWesternChart } from "@/western/chart";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import { ASPECT_ZH, HOUSE_SYSTEM_SHORT, POINT_ZH, WESTERN_WARNING_ZH } from "@/western/names";
import { settingsFromPrefs, useWesternPrefs, type WesternPrefs } from "@/western/prefs";
import type { PointId, WesternChart } from "@/western/types";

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
          <Link className="button" href={`/new?id=${encodeURIComponent(profile.id)}`}>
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

  const tzId = profile.birth.tzId;
  const [date, time] = profile.birth.localDateTime.split("T");
  const toggle = (id: PointId) => setSelected((cur) => (cur === id ? null : id));
  // 設定改變後，原本選取的點可能已經不在盤上（例如出生時間不明時沒有軸點）
  const selectedPoint = selected ? (chart.points.find((p) => p.id === selected) ?? null) : null;
  const houses = chart.houses;
  const day = chart.day;

  return (
    <div className="stack w-wide">
      <header className="stack">
        <div className="row">
          <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>{profile.label}</h1>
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
