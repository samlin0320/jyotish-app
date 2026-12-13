// SPDX-License-Identifier: AGPL-3.0-only
// 主限推運（primary directions）頁面。普拉西度半弧法，可選鑰匙、方向、相位框架與年齡範圍。
// 每一筆同時標出推進星到位時落在埃及界的哪一界，也就是參考來源「主限／界限盤」那一頁的界限部分。
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Tabs } from "@/components/Tabs";
import { DIRECTION_FRAME_ZH, DIRECTION_KEY_ZH, DIRECTION_SENSE_ZH } from "@/components/western/advanced/names";
import { ChartContextNotice, useChartContext } from "@/components/western/advanced/useChartContext";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Profile } from "@/lib/storage";
import { circumambulation } from "@/western/advanced/circumambulation";
import { decennials, startingLord } from "@/western/advanced/decennials";
import { localSiderealTimeFromMc } from "@/western/advanced/localSpace";
import { progressedSolarReturn } from "@/western/advanced/progressedReturn";
import { localDateTimeString } from "@/western/returns";
import {
  MAX_DIRECTION_AGE,
  primaryDirections,
  type DirectionBody,
  type DirectionFrame,
  type DirectionKey,
  type DirectionSense,
} from "@/western/advanced/primaryDirections";
import { computeWesternChart } from "@/western/chart";
import { termOf } from "@/western/classical/dignities";

import { PROFECTION_YEAR_DAYS } from "@/western/classical/timeLords";
import type { WesternEphemeris } from "@/western/ephemeris";
import { ASPECT_ZH, POINT_ZH, formatArc, formatZodiac } from "@/western/names";
import type { PointId, WesternSettings } from "@/western/types";

/** 可以當指示星的點：古典上用的五個「生命點」加上四軸 */
const SIGNIFICATORS: PointId[] = ["asc", "mc", "sun", "moon", "fortune"];
/** 可以當推進星的點 */
const PROMISSORS: PointId[] = [
  "sun",
  "moon",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
  "northNode",
];
/** 繞行可以當指示星的點 */
const CIRCUM_POINTS: PointId[] = ["asc", "mc", "sun", "moon", "fortune"];
/** 表格最多列幾筆 */
const MAX_ROWS = 200;
const DAY_MS = 86_400_000;

export function DirectionsView() {
  const context = useChartContext();
  if (context.status !== "ready") return <ChartContextNotice context={context} />;
  return <DirectionsBody profile={context.profile} settings={context.settings} eph={context.eph} />;
}

function DirectionsBody({
  profile,
  settings,
  eph,
}: {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
}) {
  const [tab, setTab] = useState("directions");
  const [circumPoint, setCircumPoint] = useState<PointId>("asc");
  const [psrYear, setPsrYear] = useState(() => new Date().getFullYear());
  const [key, setKey] = useState<DirectionKey>("naibod");
  const [frame, setFrame] = useState<DirectionFrame | "both">("zodiacal");
  const [sense, setSense] = useState<DirectionSense | "both">("direct");
  const [fromAge, setFromAge] = useState(0);
  const [toAge, setToAge] = useState(MAX_DIRECTION_AGE);
  const [significator, setSignificator] = useState<PointId | "all">("all");

  const settingsKey = JSON.stringify(settings);
  const result = useMemo(() => {
    try {
      const chart = computeWesternChart(profile.birth, settings, eph);
      if (!chart.houses) return { error: "出生時間不明，算不出主限推運。這一項完全依賴出生時刻。" };
      return { chart, ramc: localSiderealTimeFromMc(chart.houses.mc, chart.meta.obliquity) };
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
          <h1>古典推運</h1>
          <Link className="button" href={`/western/chart?id=${profile.id}`}>
            回到本命盤
          </Link>
        </div>
        <p className="error-box">{result.error}</p>
      </main>
    );
  }

  const { chart, ramc } = result as { chart: ReturnType<typeof computeWesternChart>; ramc: number };
  const pick = (ids: PointId[]): DirectionBody[] =>
    chart.points
      .filter((p) => ids.includes(p.id))
      .map((p) => ({ id: p.id, longitude: p.longitude, latitude: p.latitude }));

  const chosen = significator === "all" ? SIGNIFICATORS : [significator];
  const events = primaryDirections(pick(chosen), pick(PROMISSORS), {
    ramc,
    latitude: profile.birth.latitude,
    obliquity: chart.meta.obliquity,
    key,
    senses: sense === "both" ? ["direct", "converse"] : [sense],
    frames: frame === "both" ? ["mundane", "zodiacal"] : [frame],
    maxAge: toAge,
  }).filter((e) => e.age >= fromAge);

  const shown = events.slice(0, MAX_ROWS);
  const dateOf = (age: number) => formatDate(chart.meta.utc + age * PROFECTION_YEAR_DAYS * DAY_MS, profile.birth.tzId);


  const directionsPanel = (
    <div className="stack">
      <p className="a-note">
        主限推運用的是天球的<strong>周日運動</strong>：把推進星沿著它自己的半弧帶到指示星的位置，
        走過的赤經弧再用一把「鑰匙」換成年歲。這一頁採普拉西度半弧法，
        <strong>流派很多，換一種分弧法或鑰匙結果會不一樣</strong>，所以上面的選項請自己確認要用哪一組。
        表格最後一欄是推進星到位時落在埃及界的哪一界。
        日期以回歸年長 365.2422 日換算，只到日，不是精確到時刻的食甚式計算。
      </p>

      <div className="a-form">
        <label>
          <span>指示星</span>
          <select value={significator} onChange={(e) => setSignificator(e.target.value as PointId | "all")}>
            <option value="all">全部</option>
            {SIGNIFICATORS.map((id) => (
              <option key={id} value={id}>
                {POINT_ZH[id]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>鑰匙</span>
          <select value={key} onChange={(e) => setKey(e.target.value as DirectionKey)}>
            <option value="naibod">{DIRECTION_KEY_ZH.naibod}</option>
            <option value="ptolemy">{DIRECTION_KEY_ZH.ptolemy}</option>
          </select>
        </label>
        <label>
          <span>相位框架</span>
          <select value={frame} onChange={(e) => setFrame(e.target.value as DirectionFrame | "both")}>
            <option value="zodiacal">{DIRECTION_FRAME_ZH.zodiacal}</option>
            <option value="mundane">{DIRECTION_FRAME_ZH.mundane}</option>
            <option value="both">兩者都要</option>
          </select>
        </label>
        <label>
          <span>方向</span>
          <select value={sense} onChange={(e) => setSense(e.target.value as DirectionSense | "both")}>
            <option value="direct">{DIRECTION_SENSE_ZH.direct}</option>
            <option value="converse">{DIRECTION_SENSE_ZH.converse}</option>
            <option value="both">兩者都要</option>
          </select>
        </label>
        <label>
          <span>起始年齡</span>
          <input
            type="number"
            value={fromAge}
            min={0}
            max={MAX_DIRECTION_AGE}
            step={1}
            onChange={(e) => setFromAge(Math.min(toAge, Math.max(0, Number(e.target.value))))}
          />
        </label>
        <label>
          <span>結束年齡</span>
          <input
            type="number"
            value={toAge}
            min={0}
            max={MAX_DIRECTION_AGE}
            step={1}
            onChange={(e) => setToAge(Math.min(MAX_DIRECTION_AGE, Math.max(fromAge, Number(e.target.value))))}
          />
        </label>
      </div>

      <p className="a-axis-read">
        共 {events.length} 筆{events.length > MAX_ROWS ? `，以下列出最前面 ${MAX_ROWS} 筆` : ""}。
      </p>

      {shown.length === 0 ? (
        <p className="muted">這個範圍內沒有推運事件。把年齡範圍放寬，或改選別的指示星。</p>
      ) : (
        <div className="a-wrap">
          <table className="a-table">
            <thead>
              <tr>
                <th scope="col">M／Z</th>
                <th scope="col">推進星</th>
                <th scope="col">相位</th>
                <th scope="col">方向</th>
                <th scope="col">指示星</th>
                <th scope="col">推進弧</th>
                <th scope="col">年歲</th>
                <th scope="col">日期</th>
                <th scope="col">埃及界</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e, i) => (
                <tr key={`${e.significator}-${e.promissor}-${e.frame}-${e.sense}-${e.aspect}-${i}`}>
                  <td>{e.frame === "mundane" ? "M" : "Z"}</td>
                  <th scope="row">{POINT_ZH[e.promissor]}</th>
                  <td>{e.frame === "mundane" ? "本位合" : ASPECT_ZH[e.aspect]}</td>
                  <td>{DIRECTION_SENSE_ZH[e.sense]}</td>
                  <td>{POINT_ZH[e.significator]}</td>
                  <td className="a-num">{formatArc(e.arc)}</td>
                  <td className="a-num">{e.age.toFixed(2)}</td>
                  <td className="a-num">{dateOf(e.age)}</td>
                  <td>
                    {POINT_ZH[termOf(e.longitude).ruler]}　{formatZodiac(e.longitude)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const circumSignificator = chart.points.find((p) => p.id === circumPoint);
  const circumPeriods = circumSignificator
    ? circumambulation(circumSignificator.longitude, {
        latitude: profile.birth.latitude,
        obliquity: chart.meta.obliquity,
        key,
        maxAge: toAge,
      }).filter((period) => period.endAge >= fromAge)
    : [];

  const circumPanel = (
    <div className="stack">
      <p className="a-note">
        繞行把指示星沿黃道往前推，每進入一段「界」就換一位界主星掌管那一段人生。
        和主限推運的差別在<strong>量弧的方式</strong>：繞行用的是
        <strong>星座上升表</strong>（各段黃道在出生緯度的上升時間，也就是斜上升差），
        不是半弧法。古典上多半配一度一年，這裡沿用上面選的鑰匙。
        界用埃及界。緯度超過極圈時算不出上升時間，那種情況這一頁會是空的。
      </p>
      <div className="a-form">
        <label>
          <span>指示星</span>
          <select value={circumPoint} onChange={(e) => setCircumPoint(e.target.value as PointId)}>
            {CIRCUM_POINTS.map((id) => (
              <option key={id} value={id}>
                {POINT_ZH[id]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {circumPeriods.length === 0 ? (
        <p className="muted">這個範圍內沒有界期。放寬年齡範圍，或換一顆指示星。</p>
      ) : (
        <div className="a-wrap">
          <table className="a-table">
            <thead>
              <tr>
                <th scope="col">界主星</th>
                <th scope="col">界的範圍</th>
                <th scope="col">上升弧</th>
                <th scope="col">起</th>
                <th scope="col">迄</th>
                <th scope="col">日期</th>
              </tr>
            </thead>
            <tbody>
              {circumPeriods.map((period) => (
                <tr key={`${period.fromLongitude}-${period.arc}`}>
                  <th scope="row">{POINT_ZH[period.ruler]}</th>
                  <td>
                    {formatZodiac(period.fromLongitude)} → {formatZodiac(period.toLongitude)}
                  </td>
                  <td className="a-num">{formatArc(period.arc)}</td>
                  <td className="a-num">{period.startAge.toFixed(2)} 歲</td>
                  <td className="a-num">{period.endAge.toFixed(2)} 歲</td>
                  <td className="a-num">{dateOf(period.startAge)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const isDayChart = chart.day.isDayChart;
  const decennialList =
    isDayChart === null ? [] : decennials(chart.meta.utc, isDayChart, toAge).filter((d) => d.endAge >= fromAge);

  const decennialPanel = (
    <div className="stack">
      <p className="a-note">
        希臘十年一輪是 <strong>129 個月</strong>，也就是 10 年 9 個月；七顆星依序各掌管一段，
        每段的月數就是它的「小年數」（日 19、月 25、水 20、金 8、火 15、木 12、土 30，相加 129）。
        次序用<strong>迦勒底星序</strong>，晝生盤從太陽起、夜生盤從月亮起；下一輪換成星序的下一顆。
        這裡一個月固定 30 日、一年固定 360 日，所以表上的年紀是 360 日年，和上面兩個分頁的回歸年不同。
      </p>
      {isDayChart === null ? (
        <p className="muted">出生時間不明，分不出晝夜，排不出希臘十年。</p>
      ) : (
        <>
          <p className="a-axis-read">
            {isDayChart ? "晝生盤，從太陽起運" : "夜生盤，從月亮起運"}（起運星：
            {POINT_ZH[startingLord(isDayChart)]}）
          </p>
          <div className="a-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th scope="col">輪</th>
                  <th scope="col">主星</th>
                  <th scope="col">子期</th>
                  <th scope="col">月數</th>
                  <th scope="col">起始日期</th>
                  <th scope="col">年紀</th>
                </tr>
              </thead>
              <tbody>
                {decennialList.flatMap((period) =>
                  period.subPeriods.map((sub, i) => (
                    <tr key={`${period.index}-${sub.lord}`}>
                      {i === 0 ? (
                        <th scope="row" rowSpan={7}>
                          第 {period.index + 1} 輪
                        </th>
                      ) : null}
                      {i === 0 ? <td rowSpan={7}>{POINT_ZH[period.lord]}</td> : null}
                      <td>{POINT_ZH[sub.lord]}</td>
                      <td className="a-num">{sub.months}</td>
                      <td className="a-num">{formatDate(sub.startUtc, profile.birth.tzId)}</td>
                      <td className="a-num">{sub.startAge.toFixed(2)}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );


  // 次限日返：算出返照時刻與那一刻的盤。JSX 不放在 try 裡面
  const psrData = (() => {
    try {
      const psr = progressedSolarReturn(eph, { natal: chart, targetUtc: Date.UTC(psrYear, 11, 31, 12, 0) });
      const psrChart = computeWesternChart(
        {
          localDateTime: localDateTimeString(psr.moment.utc, profile.birth.tzId),
          timePrecision: "exact" as const,
          tzId: profile.birth.tzId,
          latitude: profile.birth.latitude,
          longitude: profile.birth.longitude,
        },
        settings,
        eph,
      );
      return { psr, psrChart, error: null };
    } catch (error: unknown) {
      return { psr: null, psrChart: null, error: error instanceof Error ? error.message : String(error) };
    }
  })();

  const psrPanel =
    psrData.error !== null || psrData.psr === null || psrData.psrChart === null ? (
      <p className="error-box">{psrData.error ?? "算不出次限日返。"}</p>
    ) : (
      ((psr, psrChart) => (
        <div className="stack">
          <p className="a-note">
            次限日返把次限推運與太陽返照合起來：先用次限推運把太陽推到目標日期，得到
            <strong>次限太陽</strong>的度數，再找行運太陽回到那個度數的時刻，以該時刻起盤。
            次限太陽每年約前進 1°、行運太陽每日約走 1°，所以這張盤比一般的太陽返照每年晚大約「年紀」那麼多天。
            <strong>這個定義沒有和參考來源核對過</strong>：對方那一頁只看得到「返照時間」顯示出生時刻，
            而「次限太陽回到本命太陽」那個定義在 0 歲也會得到出生時刻，單一個觀察值分不出是哪一種。
            盤以出生地起算，要換地點請用本命盤的返照頁。
          </p>
          <div className="a-form">
            <label>
              <span>年份</span>
              <input
                type="number"
                value={psrYear}
                min={1800}
                max={2200}
                step={1}
                onChange={(e) => setPsrYear(Math.min(2200, Math.max(1800, Number(e.target.value))))}
              />
            </label>
          </div>
          <div className="a-wrap">
            <table className="a-table">
              <tbody>
                <tr>
                  <th scope="row">次限日返時刻</th>
                  <td className="a-num">{formatDateTime(psr.moment.utc, profile.birth.tzId)}</td>
                </tr>
                <tr>
                  <th scope="row">同年的太陽返照</th>
                  <td className="a-num">{formatDateTime(psr.ordinary.utc, profile.birth.tzId)}</td>
                </tr>
                <tr>
                  <th scope="row">晚了</th>
                  <td className="a-num">{psr.offsetDays.toFixed(2)} 日</td>
                </tr>
                <tr>
                  <th scope="row">次限太陽</th>
                  <td className="a-num">{formatZodiac(psr.progressedSunLongitude)}</td>
                </tr>
                <tr>
                  <th scope="row">本命太陽</th>
                  <td className="a-num">{formatZodiac(psr.natalSunLongitude)}</td>
                </tr>
                <tr>
                  <th scope="row">推運弧</th>
                  <td className="a-num">{formatArc(psr.progressedArc)}</td>
                </tr>
                <tr>
                  <th scope="row">推運日數</th>
                  <td className="a-num">{psr.progressionDays.toFixed(2)} 日</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="a-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th scope="col">星體</th>
                  <th scope="col">位置</th>
                  <th scope="col">宮</th>
                </tr>
              </thead>
              <tbody>
                {psrChart.points
                  .filter((point) => point.kind === "planet" || point.id === "asc" || point.id === "mc")
                  .map((point) => (
                    <tr key={point.id}>
                      <th scope="row">{POINT_ZH[point.id]}</th>
                      <td className="a-num">
                        {formatZodiac(point.longitude)}
                        {point.speed < 0 ? "　逆" : ""}
                      </td>
                      <td className="a-num">{point.house ?? "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      ))(psrData.psr, psrData.psrChart)
    );

  return (
    <main className="a-root container stack">
      <div className="a-head">
        <h1>古典推運</h1>
        <Link className="button" href={`/western/chart?id=${profile.id}`}>
          回到本命盤
        </Link>
      </div>
      <p className="a-sub">
        {profile.label}　{profile.placeName}　普拉西度半弧法．{DIRECTION_KEY_ZH[key]}
      </p>

      <Tabs
        label="古典推運的檢視方式"
        selected={tab}
        onSelect={setTab}
        tabs={[
          { id: "directions", label: "主限推運", focusablePanel: true, render: () => directionsPanel },
          { id: "circum", label: "繞行", focusablePanel: true, render: () => circumPanel },
          { id: "decennials", label: "希臘十年", focusablePanel: true, render: () => decennialPanel },
          { id: "psr", label: "次限日返", focusablePanel: true, render: () => psrPanel },
        ]}
      />
    </main>
  );
}
