// SPDX-License-Identifier: AGPL-3.0-only
// 「星力（Shadbala）」分頁：七曜的六力、總分與古典門檻，另有位置力、時間力的明細。
// 計算全部在瀏覽器內完成（src/core/jyotish/shadbala*.ts），出生資料不離開這台裝置。
"use client";

import { useEffect, useState } from "react";
import { SEVEN } from "@/core/constants";
import { loadShadbalaSwe, runShadbala, type ShadbalaRun } from "@/core/jyotish/shadbala-astro";
import type { PlanetShadbala, SevenId } from "@/core/jyotish/shadbala";
import { Glyph, type ExtraPanelProps } from "./shared";

type View = "total" | "sthana" | "kala";
type Unit = "virupa" | "rupa";

const IDS = SEVEN as SevenId[];

export function ShadbalaPanel({ chart, profile }: ExtraPanelProps) {
  const [view, setView] = useState<View>("total");
  const [unit, setUnit] = useState<Unit>("virupa");
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; message: string } | { status: "ready"; run: ShadbalaRun | null }
  >({ status: "loading" });

  const { latitude, longitude, tzId } = profile.birth;
  useEffect(() => {
    let cancelled = false;
    loadShadbalaSwe("/swisseph.wasm")
      .then((swe) => {
        if (cancelled) return;
        setState({ status: "ready", run: runShadbala(swe, chart, { latitude, longitude, tzId }) });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [chart, latitude, longitude, tzId]);

  if (!chart.lagna) return <p className="muted">出生時間不明，沒有上升與日出時刻，無法計算星力。</p>;
  if (state.status === "loading") return <p className="muted" role="status">計算星力中…</p>;
  if (state.status === "error") return <p className="error-box">計算星力時發生錯誤：{state.message}</p>;
  const run = state.run;
  if (!run) return <p className="muted">無法計算星力。</p>;

  const num = (virupa: number) => (unit === "rupa" ? (virupa / 60).toFixed(2) : virupa.toFixed(2));
  const unitLabel = unit === "rupa" ? "Rupa" : "Shashtiamsa";

  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          查看：
          <select value={view} onChange={(e) => setView(e.target.value as View)}>
            <option value="total">總表</option>
            <option value="sthana">位置力明細</option>
            <option value="kala">時間力明細</option>
          </select>
        </label>
        <label className="pill">
          單位：
          <select value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            <option value="virupa">Shashtiamsa</option>
            <option value="rupa">Rupa</option>
          </select>
        </label>
        <span className="spacer" />
        <span className="muted small">1 Rupa = 60 Shashtiamsa</span>
      </div>

      {view === "total" ? <TotalTable run={run} num={num} unitLabel={unitLabel} /> : null}
      {view === "sthana" ? <SthanaTable run={run} num={num} unitLabel={unitLabel} /> : null}
      {view === "kala" ? <KalaTable run={run} num={num} unitLabel={unitLabel} /> : null}

      {run.wars.length > 0 ? (
        <p className="muted small">
          這張盤有行星戰爭（Graha Yuddha）：
          {run.wars.map(([win, lose]) => (
            <span key={win + lose}>
              {" "}
              <Glyph id={win} />勝<Glyph id={lose} />
            </span>
          ))}
          ，已計入時間力的 Yuddha。
        </p>
      ) : null}

      <section className="notice" role="note" aria-label="計算方式">
        <p>
          <strong>計算方式</strong>：依 BPHS 第 27 章與 B. V. Raman《Graha and Bhava Balas》的步驟。位置力含 Uchcha、
          Saptavargaja（D1、D2、D3、D7、D9、D12、D30）、Ojayugma、Kendradi、Drekkana；時間力含 Natonnata、Paksha、Tribhaga、
          Abda／Masa／Vara／Hora 主星、Ayana、Yuddha；運動力為 Cheshta Kendra；凝視力為吉星減凶星的 Drishti 之和 ÷ 4。
        </p>
        <ul>
          <li>各家軟體的 Shadbala 數值常有出入，運動力與時間力的細節尤其多變；本頁的數字與其他軟體不同時，不代表哪一邊有錯。</li>
          <li>
            月亮的 Paksha Bala 依古典作法加倍；Hora 以日出起算的時鐘小時計；Kendradi 用整宮制，方向力的十宮用等宮（上升度數 − 90°）。
          </li>
          <li>* 日、月的運動力就是時間力裡的 Ayana（太陽）與 Paksha（月亮），顯示但不重複計入總分。</li>
          <li>
            日出 {formatClock(run.sunriseUtc, tzId)}、日落 {formatClock(run.sunsetUtc, tzId)}（當地時間）
            {run.sunTimesEstimated ? "，這個地點取不到日出日落，改以 06:00／18:00 估算" : ""}。
          </li>
        </ul>
      </section>
    </div>
  );
}

function formatClock(utcMs: number, tzId: string): string {
  return new Intl.DateTimeFormat("zh-TW", { timeZone: tzId, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(utcMs),
  );
}

interface TableProps {
  run: ShadbalaRun;
  num: (virupa: number) => string;
  unitLabel: string;
}

function TotalTable({ run, num, unitLabel }: TableProps) {
  return (
    <div className="table-wrap data-table">
      <table>
        <caption className="sr-only">七曜的六力與總分（單位：{unitLabel}）</caption>
        <thead>
          <tr>
            <th scope="col">行星</th>
            <th scope="col">總分</th>
            <th scope="col">達標門檻</th>
            <th scope="col">達標 Rupa</th>
            <th scope="col">滿足率</th>
            <th scope="col">差額</th>
            <th scope="col">位置力</th>
            <th scope="col">方向力</th>
            <th scope="col">時間力</th>
            <th scope="col">運動力</th>
            <th scope="col">自然力</th>
            <th scope="col">凝視力</th>
          </tr>
        </thead>
        <tbody>
          {IDS.map((id) => {
            const p = run.planets[id];
            return (
              <tr key={id}>
                <th scope="row">
                  <Glyph id={id} withName />
                </th>
                <td className="num">{num(p.total)}</td>
                <td className="num">{p.required.toFixed(2)}</td>
                <td className="num">
                  {p.rupa.toFixed(2)}
                  <span className="tag">{p.passed ? "達標" : "未達標"}</span>
                </td>
                <td className="num">
                  <RatioBar planet={p} />
                </td>
                <td className="num">
                  {p.surplus >= 0 ? "+" : "−"}
                  {Math.abs(p.surplus).toFixed(2)}
                </td>
                <td className="num">{num(p.sthana.total)}</td>
                <td className="num">{num(p.dig)}</td>
                <td className="num">{num(p.kala.total)}</td>
                <td className="num">
                  {num(p.cheshta)}
                  {p.cheshtaCounted ? null : (
                    <span title="日、月的運動力就是時間力裡的 Ayana、Paksha，不重複計入總分">*</span>
                  )}
                </td>
                <td className="num">{num(p.naisargika)}</td>
                <td className="num">{num(p.drik)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 滿足率：百分比加一條橫條，100% 處有一條刻度 */
function RatioBar({ planet }: { planet: PlanetShadbala }) {
  const percent = planet.ratio * 100;
  const width = Math.max(0, Math.min(100, percent / 2)); // 橫條滿格代表 200%
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
      <span
        role="img"
        aria-label={`滿足率 ${percent.toFixed(0)}%`}
        style={{
          position: "relative",
          display: "inline-block",
          inlineSize: "5rem",
          blockSize: "0.55rem",
          borderRadius: "999px",
          background: "var(--line)",
          overflow: "hidden",
        }}
      >
        <span
          style={{
            position: "absolute",
            insetBlock: 0,
            insetInlineStart: 0,
            inlineSize: `${width}%`,
            background: planet.passed ? "var(--accent)" : "var(--muted)",
          }}
        />
        <span
          style={{ position: "absolute", insetBlock: 0, insetInlineStart: "50%", inlineSize: "2px", background: "var(--text)" }}
        />
      </span>
      {percent.toFixed(0)}%
    </span>
  );
}

function SthanaTable({ run, num, unitLabel }: TableProps) {
  const rows: [string, (p: PlanetShadbala) => number][] = [
    ["Uchcha 旺弱", (p) => p.sthana.uchcha],
    ["Saptavargaja 七分盤", (p) => p.sthana.saptavargaja],
    ["Ojayugma 奇偶", (p) => p.sthana.ojayugma],
    ["Kendradi 角宮", (p) => p.sthana.kendradi],
    ["Drekkana", (p) => p.sthana.drekkana],
    ["位置力合計", (p) => p.sthana.total],
  ];
  return <DetailTable run={run} num={num} unitLabel={unitLabel} caption="位置力（Sthana Bala）明細" rows={rows} />;
}

function KalaTable({ run, num, unitLabel }: TableProps) {
  const rows: [string, (p: PlanetShadbala) => number][] = [
    ["Natonnata 晝夜", (p) => p.kala.natonnata],
    ["Paksha 月相", (p) => p.kala.paksha],
    ["Tribhaga 三分", (p) => p.kala.tribhaga],
    ["Abda 年主", (p) => p.kala.abda],
    ["Masa 月主", (p) => p.kala.masa],
    ["Vara 日主", (p) => p.kala.vara],
    ["Hora 時主", (p) => p.kala.hora],
    ["Ayana 南北", (p) => p.kala.ayana],
    ["Yuddha 戰爭", (p) => p.kala.yuddha],
    ["時間力合計", (p) => p.kala.total],
  ];
  return <DetailTable run={run} num={num} unitLabel={unitLabel} caption="時間力（Kala Bala）明細" rows={rows} />;
}

function DetailTable({
  run,
  num,
  unitLabel,
  caption,
  rows,
}: TableProps & { caption: string; rows: [string, (p: PlanetShadbala) => number][] }) {
  return (
    <div className="table-wrap data-table">
      <table>
        <caption className="sr-only">
          {caption}（單位：{unitLabel}）
        </caption>
        <thead>
          <tr>
            <th scope="col">項目</th>
            {IDS.map((id) => (
              <th scope="col" key={id}>
                <Glyph id={id} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, pick], index) => (
            <tr key={label} style={index === rows.length - 1 ? { fontWeight: 700 } : undefined}>
              <th scope="row">{label}</th>
              {IDS.map((id) => (
                <td className="num" key={id}>
                  {num(pick(run.planets[id]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
