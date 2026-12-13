// SPDX-License-Identifier: AGPL-3.0-only
// 90 度盤（漢堡學派）頁面。一支可移動的分析軸，下面列出三種接觸：軸接觸、中點樹、行星公式。
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Tabs } from "@/components/Tabs";
import { DialSvg } from "@/components/western/advanced/DialSvg";
import { CONTACT_KIND_ZH } from "@/components/western/advanced/names";
import { ChartContextNotice, useChartContext } from "@/components/western/advanced/useChartContext";
import type { Profile } from "@/lib/storage";
import {
  DEFAULT_AXIS_ORB,
  MAX_AXIS_ORB,
  MIN_AXIS_ORB,
  formulaContacts,
  midpointContacts,
  pointContacts,
  type DialContact,
} from "@/western/advanced/dial";
import { computeWesternChart } from "@/western/chart";
import { dial90, type MidpointInput } from "@/western/classical/midpoints";
import type { WesternEphemeris } from "@/western/ephemeris";
import { HOUSE_SYSTEM_SHORT, POINT_ZH, formatArc, formatZodiac } from "@/western/names";
import type { PointId, WesternSettings } from "@/western/types";

/** 分析軸的微調步進：1′ */
const FINE_STEP = 1 / 60;
/** 90 度盤上不重複畫的點：下降與天底在盤上與上升、天頂重疊 */
const HIDDEN: PointId[] = ["dsc", "ic"];

/** 把有號差距寫成 ±0°00′00″ */
function formatOffset(offset: number): string {
  const sign = offset < 0 ? "−" : "+";
  return `${sign}${formatArc(Math.abs(offset))}`;
}

export function DialView() {
  const context = useChartContext();
  if (context.status !== "ready") return <ChartContextNotice context={context} />;
  return <DialBody profile={context.profile} settings={context.settings} eph={context.eph} />;
}

function DialBody({
  profile,
  settings,
  eph,
}: {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
}) {
  const [follow, setFollow] = useState<PointId | "fixed">("mc");
  const [fixedDial, setFixedDial] = useState(0);
  const [orb, setOrb] = useState(DEFAULT_AXIS_ORB);
  const [tab, setTab] = useState("points");
  const [selected, setSelected] = useState<PointId | null>(null);

  const settingsKey = JSON.stringify(settings);
  const natal = useMemo<{ chart?: ReturnType<typeof computeWesternChart>; error?: string }>(() => {
    try {
      return { chart: computeWesternChart(profile.birth, settings, eph) };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // settingsKey 代表 settings 的內容；settings 每次 render 都是新物件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph]);

  if (natal.error || !natal.chart) {
    return (
      <main className="a-root container stack">
        <p className="error-box">排本命盤時發生錯誤：{natal.error ?? "未知的錯誤"}</p>
        <Link className="button" href="/western">
          回到命盤清單
        </Link>
      </main>
    );
  }
  const chart = natal.chart;

  const points: MidpointInput[] = chart.points
    .filter((p) => !HIDDEN.includes(p.id))
    .map((p) => ({ id: p.id, longitude: p.longitude }));

  const followed = follow === "fixed" ? null : points.find((p) => p.id === follow);
  const axisDial = followed ? dial90(followed.longitude) : fixedDial;

  const onAxis = pointContacts(axisDial, points, orb);
  const tree = midpointContacts(axisDial, points, orb);
  const formulas = formulaContacts(axisDial, points, orb);

  const kindCell = (contact: DialContact) => (
    <>
      <td className="a-num">{formatOffset(contact.offset)}</td>
      <td>{CONTACT_KIND_ZH[contact.kind]}</td>
    </>
  );

  const nudge = (delta: number) => {
    setFollow("fixed");
    setFixedDial((prev) => {
      const base = followed ? dial90(followed.longitude) : prev;
      return ((base + delta) % 90 + 90) % 90;
    });
  };

  return (
    <main className="a-root container stack">
      <div className="a-head">
        <h1>90 度盤</h1>
        <Link className="button" href={`/western/chart?id=${profile.id}`}>
          回到本命盤
        </Link>
      </div>
      <p className="a-sub">
        {profile.label}　{profile.placeName}　漢堡占星．90° 盤．回歸黃道．
        {HOUSE_SYSTEM_SHORT[settings.houseSystem]}
      </p>

      <p className="a-note">
        90 度盤把 360° 壓縮成 90°，合、刑、沖三種硬相位因此落在同一個位置；
        再隔 45° 的半四分、八分之三相則算「45° 間接接觸」。
        本程式<strong>算不出漢堡學派的八顆虛星</strong>（丘比特、哈得斯、宙斯、克洛諾斯、阿波羅、
        阿得門圖斯、弗卡奴斯、波塞冬），因為專案採用的 Moshier 星曆沒有這些虛構天體，
        所以盤上只有十大行星、交點、莉莉絲、福點與上升、天頂。
      </p>

      <div className="a-form">
        <label>
          <span>分析軸</span>
          <select
            value={follow}
            onChange={(e) => {
              const value = e.target.value as PointId | "fixed";
              if (value === "fixed" && followed) setFixedDial(dial90(followed.longitude));
              setFollow(value);
            }}
          >
            <option value="fixed">固定</option>
            {points.map((p) => (
              <option key={p.id} value={p.id}>
                跟隨 {POINT_ZH[p.id]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>容許度（度）</span>
          <input
            type="number"
            value={orb}
            min={MIN_AXIS_ORB}
            max={MAX_AXIS_ORB}
            step={0.1}
            onChange={(e) => setOrb(Math.min(MAX_AXIS_ORB, Math.max(MIN_AXIS_ORB, Number(e.target.value))))}
          />
        </label>
        <div className="a-fine" role="group" aria-label="微調分析軸">
          <button type="button" className="button" onClick={() => nudge(-FINE_STEP)}>
            −1′
          </button>
          <button type="button" className="button" onClick={() => nudge(FINE_STEP)}>
            +1′
          </button>
        </div>
      </div>

      <p className="a-axis-read">
        分析軸 <strong>{formatArc(axisDial)}</strong>
        {followed ? `（跟隨${POINT_ZH[followed.id]}，原始黃經 ${formatZodiac(followed.longitude)}）` : "（固定）"}
        ．容許度 ±{formatArc(orb)}
      </p>

      <div className="a-wheel">
        <DialSvg
          points={points.map((p) => ({ id: p.id, dial: dial90(p.longitude), longitude: p.longitude }))}
          axisDial={axisDial}
          title={`${profile.label} 的 90 度盤`}
          selected={selected}
          onSelect={(id) => setSelected((prev) => (prev === id ? null : id))}
        />
      </div>

      <Tabs
        label="90 度盤的接觸"
        selected={tab}
        onSelect={setTab}
        tabs={[
          {
            id: "points",
            label: `軸接觸 ${onAxis.length}`,
            focusablePanel: true,
            render: () =>
              onAxis.length === 0 ? (
                <p className="muted">目前的容許度之下沒有點落在軸上。</p>
              ) : (
                <div className="a-wrap">
                  <table className="a-table">
                    <thead>
                      <tr>
                        <th scope="col">點</th>
                        <th scope="col">黃經</th>
                        <th scope="col">差距</th>
                        <th scope="col">接觸</th>
                      </tr>
                    </thead>
                    <tbody>
                      {onAxis.map((hit) => (
                        <tr key={hit.point}>
                          <th scope="row">{POINT_ZH[hit.point]}</th>
                          <td>{formatZodiac(hit.longitude)}</td>
                          {kindCell(hit)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
          },
          {
            id: "tree",
            label: `中點樹 ${tree.length}`,
            focusablePanel: true,
            render: () =>
              tree.length === 0 ? (
                <p className="muted">目前的容許度之下沒有中點落在軸上。</p>
              ) : (
                <div className="a-wrap">
                  <table className="a-table">
                    <thead>
                      <tr>
                        <th scope="col">中點</th>
                        <th scope="col">黃經</th>
                        <th scope="col">差距</th>
                        <th scope="col">接觸</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tree.map((hit) => (
                        <tr key={`${hit.a}|${hit.b}`}>
                          <th scope="row">
                            {POINT_ZH[hit.a]}／{POINT_ZH[hit.b]}
                          </th>
                          <td>{formatZodiac(hit.longitude)}</td>
                          {kindCell(hit)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
          },
          {
            id: "formulas",
            label: `行星公式 ${formulas.length}`,
            focusablePanel: true,
            render: () => (
              <div className="stack">
                <p className="muted">
                  漢堡學派的行星圖式：A ＋ B －  C 落在分析軸上，等價於「A、B 的中點與 C、軸的中點重合」。
                  參考來源也有這個分頁，但內容沒有觀察到，所以這裡用的是公開文獻的標準寫法，呈現方式是自己定的。
                </p>
                {formulas.length === 0 ? (
                  <p className="muted">目前的容許度之下沒有公式落在軸上。</p>
                ) : (
                  <div className="a-wrap">
                    <table className="a-table">
                      <thead>
                        <tr>
                          <th scope="col">公式</th>
                          <th scope="col">黃經</th>
                          <th scope="col">差距</th>
                          <th scope="col">接觸</th>
                        </tr>
                      </thead>
                      <tbody>
                        {formulas.map((hit) => (
                          <tr key={`${hit.a}|${hit.b}|${hit.c}`}>
                            <th scope="row">
                              {POINT_ZH[hit.a]} ＋ {POINT_ZH[hit.b]} － {POINT_ZH[hit.c]}
                            </th>
                            <td>{formatZodiac(hit.longitude)}</td>
                            {kindCell(hit)}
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
