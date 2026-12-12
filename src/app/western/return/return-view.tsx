// SPDX-License-Identifier: AGPL-3.0-only
// 西洋返照盤頁面。由上到下：檔案資料 → 盤種與時刻的選擇 → 雙圈圓盤（內本命、外返照）→ 資料表格。
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { Tabs } from "@/components/Tabs";
import { HouseTable } from "@/components/western/tables";
import { BiWheelSvg, type BiWheelSelection } from "@/components/western/returns/BiWheelSvg";
import { ReturnControls, momentChoices } from "@/components/western/returns/ReturnControls";
import { ReturnSettingsForm } from "@/components/western/returns/ReturnSettingsForm";
import {
  RETURN_BODY_ZH,
  RETURN_KIND_ZH,
  RETURN_WARNING_ZH,
  formatInstant,
  formatInstantUtc,
  instantOffsetMinutes,
} from "@/components/western/returns/labels";
import { AngleCrossingTable, CrossAspectTable, ReturnPointTable } from "@/components/western/returns/tables";
import { setReturnPrefs, useReturnPrefs } from "@/components/western/returns/prefs";
import { formatCoordinate, formatOffset } from "@/lib/format";
import { useProfiles, type Profile } from "@/lib/storage";
import { computeWesternChart, pointOf } from "@/western/chart";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import type { WesternEphemeris } from "@/western/ephemeris";
import { ASPECT_ZH, HOUSE_SYSTEM_SHORT, POINT_ZH, WESTERN_WARNING_ZH, formatZodiac } from "@/western/names";
import { settingsFromPrefs, useWesternPrefs } from "@/western/prefs";
import {
  computeReturnChart,
  lunarReturnsForMonth,
  returnTargetLongitude,
  solarReturnsForYear,
  type ReturnPlace,
} from "@/western/returns";
import "./return.css";

export function WesternReturnView() {
  const params = useSearchParams();
  const profiles = useProfiles();
  const westernPrefs = useWesternPrefs();
  const returnPrefs = useReturnPrefs();
  const id = params.get("id");
  const profile = profiles?.find((p) => p.id === id) ?? null;

  const [eph, setEph] = useState<WesternEphemeris | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadWesternEphemeris()
      .then((loaded) => {
        if (!cancelled) setEph(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  if (profiles === null || westernPrefs === null || returnPrefs === null) return <p className="muted">讀取中…</p>;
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
  if (loadError) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="error-box">載入星曆時發生錯誤：{loadError}</p>
        <button
          type="button"
          className="button"
          onClick={() => {
            setLoadError(null);
            setRefresh((n) => n + 1);
          }}
        >
          再試一次
        </button>
      </div>
    );
  }
  if (!eph) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="muted" role="status">
          正在載入星曆…
        </p>
      </div>
    );
  }
  return <ReturnBody profile={profile} eph={eph} />;
}

function ReturnBody({ profile, eph }: { profile: Profile; eph: WesternEphemeris }) {
  const westernPrefs = useWesternPrefs();
  const returnPrefs = useReturnPrefs();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedUtc, setSelectedUtc] = useState<number | null>(null);
  const [selected, setSelected] = useState<BiWheelSelection | null>(null);
  const [tab, setTab] = useState("points");
  const [settingsOpen, setSettingsOpen] = useState(false);

  const kind = returnPrefs?.kind ?? "solar";
  const natalPlace = useMemo<ReturnPlace>(
    () => ({ tzId: profile.birth.tzId, latitude: profile.birth.latitude, longitude: profile.birth.longitude }),
    [profile.birth.tzId, profile.birth.latitude, profile.birth.longitude],
  );
  const stored = returnPrefs?.place ?? null;
  const place = useMemo<ReturnPlace>(
    () => (stored ? { tzId: stored.tzId, latitude: stored.latitude, longitude: stored.longitude } : natalPlace),
    [stored, natalPlace],
  );
  const placeName = stored ? stored.name : profile.placeName;

  const settingsKey = westernPrefs ? JSON.stringify(settingsFromPrefs(westernPrefs)) : null;
  const birthKey = JSON.stringify(profile.birth);
  const natal = useMemo(
    () => (westernPrefs ? computeWesternChart(profile.birth, settingsFromPrefs(westernPrefs), eph) : null),
    // birthKey 與 settingsKey 代表「內容有沒有變」，用它們當依賴，避免每次 render 都重算一張盤
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [eph, birthKey, settingsKey],
  );

  const returnWindow = useMemo(() => {
    if (!natal) return null;
    const target = returnTargetLongitude(natal, kind);
    return kind === "solar"
      ? solarReturnsForYear(eph, target, year, place.tzId)
      : lunarReturnsForMonth(eph, target, year, month, place.tzId);
  }, [eph, natal, kind, year, month, place.tzId]);

  // 實際要畫的那一次返照：使用者點過的那一次還在這個視窗裡就用它，
  // 否則用視窗內的第一次（換了盤種、年份或月份時就是這個情形）。直接推導，不在 effect 裡改狀態。
  const moment = useMemo(() => {
    if (!returnWindow) return null;
    const choices = momentChoices(returnWindow);
    const picked =
      selectedUtc === null ? undefined : choices.find((c) => Math.abs(c.moment.utc - selectedUtc) < 1000)?.moment;
    return picked ?? returnWindow.inWindow[0] ?? returnWindow.next ?? returnWindow.previous ?? null;
  }, [returnWindow, selectedUtc]);

  const result = useMemo(() => {
    if (!natal || !moment || !westernPrefs || !returnPrefs) return null;
    return computeReturnChart(eph, {
      kind,
      natal,
      moment,
      place,
      settings: settingsFromPrefs(westernPrefs),
      crossOrbs: returnPrefs.orbs,
    });
  }, [eph, natal, moment, westernPrefs, returnPrefs, kind, place]);

  if (!westernPrefs || !returnPrefs || !natal) return <p className="muted">讀取中…</p>;

  const [date, time] = profile.birth.localDateTime.split("T");
  const toggle = (next: BiWheelSelection) =>
    setSelected((cur) => (cur && cur.ring === next.ring && cur.id === next.id ? null : next));
  const returnChart = result?.chart ?? null;
  const natalBody = pointOf(natal, kind === "solar" ? "sun" : "moon");

  return (
    <div className="stack w-wide">
      <header className="stack">
        <div className="row">
          <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>{profile.label}</h1>
          <Link className="button compact" href={`/western/chart?id=${encodeURIComponent(profile.id)}`}>
            本命盤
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
          　{profile.placeName || formatCoordinate(profile.birth.latitude, profile.birth.longitude)}　
          {profile.birth.tzId}（{formatOffset(natal.meta.utcOffsetMinutes)}）
        </p>
        <p className="w-kind-line" aria-label="盤種">
          <strong>{RETURN_KIND_ZH[kind]}</strong>
          <span className="muted small">
            本命{RETURN_BODY_ZH[kind]}在{natalBody ? formatZodiac(natalBody.longitude) : "—"}
            ，返照盤就是行運{RETURN_BODY_ZH[kind]}回到這個度數的那一刻。
          </span>
        </p>
      </header>

      <ReturnControls
        kind={kind}
        year={year}
        month={month}
        tzId={place.tzId}
        window={returnWindow}
        selectedUtc={moment?.utc ?? null}
        onKind={(next) => {
          setSelectedUtc(null);
          setSelected(null);
          setReturnPrefs({ kind: next });
        }}
        onYear={(next) => {
          setSelectedUtc(null);
          setYear(next);
        }}
        onMonth={(next) => {
          setSelectedUtc(null);
          setMonth(next);
        }}
        onSelect={(utc) => setSelectedUtc(utc)}
      />

      {natal.meta.warnings.length > 0 || (result && result.warnings.length > 0) ? (
        <div className="notice" role="note" aria-label="這張盤需要留意的地方">
          <ul>
            {result?.warnings.map((w) => (
              <li key={w}>{RETURN_WARNING_ZH[w]}</li>
            ))}
            {natal.meta.warnings
              .filter((w) => w !== "time_unknown")
              .map((w) => (
                <li key={w}>本命盤：{WESTERN_WARNING_ZH[w]}</li>
              ))}
            {returnChart?.meta.warnings
              .filter((w) => w !== "time_unknown" && w !== "time_approximate")
              .map((w) => (
                <li key={w}>返照盤：{WESTERN_WARNING_ZH[w]}</li>
              ))}
          </ul>
        </div>
      ) : null}

      {!result || !returnChart ? (
        <p className="muted" role="status">
          正在計算返照時刻與盤面…
        </p>
      ) : (
        <>
          <section className="card wr-moment-card" aria-label="返照時刻與地點">
            <dl className="facts">
              <dt>返照時刻（當地）</dt>
              <dd>
                <strong>{formatInstant(result.moment.utc, place.tzId)}</strong>　
                <span className="muted">{formatOffset(instantOffsetMinutes(result.moment.utc, place.tzId))}</span>
              </dd>
              <dt>返照時刻（UTC）</dt>
              <dd>{formatInstantUtc(result.moment.utc)}</dd>
              <dt>返照地點</dt>
              <dd>
                {placeName || formatCoordinate(place.latitude, place.longitude)}
                {placeName ? `　${formatCoordinate(place.latitude, place.longitude)}` : ""}　{place.tzId}
                {stored ? <span className="tag">自訂</span> : <span className="tag">本命地點</span>}
              </dd>
              <dt>{RETURN_BODY_ZH[kind]}回到</dt>
              <dd>
                {formatZodiac(result.moment.targetLongitude)}
                <span className="muted small">
                  　誤差 {Math.abs(result.moment.residualArcseconds).toFixed(5)} 角秒・疊代 {result.moment.iterations} 次
                </span>
              </dd>
            </dl>
            <button type="button" className="button compact" onClick={() => setSettingsOpen(true)}>
              返照設定
            </button>
          </section>

          <div className="w-layout">
            <section className="stack w-wheel-col" aria-label="雙圈星盤圖">
              <div className="w-toolbar">
                <div className="w-chips">
                  <span className="w-chip">
                    {returnChart.houses ? HOUSE_SYSTEM_SHORT[returnChart.houses.used] : "無宮位"}
                  </span>
                  <span className="w-chip">回歸黃道</span>
                  <span className="w-chip">{returnChart.meta.node === "mean" ? "平均交點" : "真實交點"}</span>
                </div>
                {selected ? (
                  <button type="button" className="button compact" onClick={() => setSelected(null)}>
                    取消選取（{selected.ring === "natal" ? "本命" : "返照"}
                    {POINT_ZH[selected.id]}）
                  </button>
                ) : null}
              </div>

              <figure className="wr-wheel-box">
                <BiWheelSvg
                  natal={natal}
                  returnChart={returnChart}
                  crossAspects={result.crossAspects}
                  title={`${profile.label}的${RETURN_KIND_ZH[kind]}雙圈盤，內圈本命、外圈返照，本命上升在左方`}
                  selected={selected}
                  onSelect={toggle}
                  showDegrees={westernPrefs.showDegrees}
                />
                <figcaption className="muted small">
                  由外到內：星座環、返照宮頭（虛線）與返照星體、本命宮位與本命星體、中間是返照對本命的相位線。
                  點星體可以只看它的跨盤相位。
                </figcaption>
              </figure>

              <ul className="w-legend" aria-label="相位線的顏色">
                {(["conjunction", "opposition", "trine", "square", "sextile"] as const).map((t) => (
                  <li key={t}>
                    <span className={`w-legend-line w-aspect-${t}`} aria-hidden="true" />
                    <span>{ASPECT_ZH[t]}</span>
                    <span className="muted">{returnPrefs.orbs[t]}°</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="w-data-col" aria-label="返照盤資料">
              <Tabs
                label="返照盤資料"
                selected={tab}
                onSelect={setTab}
                tabs={[
                  {
                    id: "points",
                    label: "返照星體",
                    render: () => (
                      <ReturnPointTable
                        chart={returnChart}
                        natalHouses={result.natalHouses}
                        selected={selected}
                        onSelect={toggle}
                      />
                    ),
                  },
                  {
                    id: "cross",
                    label: `對本命相位（${result.crossAspects.length}）`,
                    focusablePanel: true,
                    render: () => (
                      <CrossAspectTable
                        aspects={result.crossAspects}
                        orbs={returnPrefs.orbs}
                        selected={selected}
                        onSelect={toggle}
                      />
                    ),
                  },
                  {
                    id: "angles",
                    label: "軸點對應",
                    focusablePanel: true,
                    render: () => <AngleCrossingTable crossings={result.angleCrossings} />,
                  },
                  {
                    id: "houses",
                    label: "返照宮位",
                    focusablePanel: true,
                    render: () => (
                      <HouseTable chart={returnChart} onSelect={(pointId) => toggle({ ring: "return", id: pointId })} />
                    ),
                  },
                ]}
              />
            </section>
          </div>

          <p className="muted small">
            計算方式：以牛頓法求出行運{RETURN_BODY_ZH[kind]}回到本命度數的時刻（收斂到 1e-7 度，約{" "}
            {kind === "solar" ? "9 毫秒" : "0.7 毫秒"}），再以該時刻與返照地點起一張完整的盤。
            起盤的當地時間只到秒，所以盤面上的{RETURN_BODY_ZH[kind]}與本命最多差{" "}
            {kind === "solar" ? "0.02" : "0.28"} 角秒。盤內相位沿用本命盤的排盤設定，對本命的相位用返照設定裡那組較小的容許度。
            度數無條件捨去到分。內容僅供文化學習與自我探索參考，不是專業建議。
          </p>
        </>
      )}

      <Modal open={settingsOpen} title="返照設定" onClose={() => setSettingsOpen(false)}>
        <ReturnSettingsForm prefs={returnPrefs} natalPlace={natalPlace} natalPlaceName={profile.placeName} />
      </Modal>
    </div>
  );
}
