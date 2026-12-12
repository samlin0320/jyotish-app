// SPDX-License-Identifier: AGPL-3.0-only
// 分享：把盤面輸出成 PNG，或複製文字摘要。全部在裝置上產生，不經過伺服器。
"use client";

import { useRef, useState } from "react";
import { ChartSvg } from "@/components/ChartSvg";
import { autofocusRef } from "@/components/Modal";
import { activeDashaPath } from "@/core/dasha";
import type { ChartFacts } from "@/core/types";
import { buildChartModel } from "@/lib/chartItems";
import { formatDegree, formatOffset } from "@/lib/format";
import {
  AYANAMSA_LABEL,
  GRAHA_EN,
  GRAHA_ZH,
  NAKSHATRA_SANSKRIT,
  NAKSHATRA_ZH,
  RASHI_EN,
  RASHI_SANSKRIT,
  RASHI_ZH,
} from "@/lib/names";
import type { ChartStyle, Profile, TermDisplay } from "@/lib/storage";
import { YOGA_TEXT } from "@/lib/yogaText";

const DASHA_LEVEL = ["Mahadasha", "Antardasha", "Pratyantardasha"];

export function summaryText(
  profile: Profile,
  chart: ChartFacts,
  now: number,
  lang: "zh" | "en",
  includeBirth: boolean,
): string {
  const zh = lang === "zh";
  const lines: string[] = [];
  const sep = zh ? "：" : ": ";
  const sign = (r: number) => (zh ? RASHI_ZH[r] : `${RASHI_EN[r]} (${RASHI_SANSKRIT[r]})`);
  lines.push(zh ? `${profile.label} 的 Jyotish 命盤` : `Jyotish chart: ${profile.label}`);
  if (includeBirth) {
    const [date, time] = profile.birth.localDateTime.split("T");
    const when = profile.birth.timePrecision === "unknown" ? date : `${date} ${time.slice(0, 5)}`;
    const zone = `${profile.birth.tzId}, ${formatOffset(chart.meta.utcOffsetMinutes)}`;
    lines.push(zh ? `出生：${when}（${zone}）` : `Born: ${when} (${zone})`);
    if (profile.placeName) lines.push(zh ? `地點：${profile.placeName}` : `Place: ${profile.placeName}`);
  }
  lines.push("");
  if (chart.lagna) {
    lines.push(`${zh ? "上升" : "Lagna"}${sep}${sign(chart.lagna.rashi)} ${formatDegree(chart.lagna.degree)}`);
  } else {
    lines.push(zh ? "上升：出生時間不明，未計算" : "Lagna: not calculated (birth time unknown)");
  }
  for (const g of chart.grahas) {
    const house = g.house === null ? "" : zh ? `，第 ${g.house} 宮` : `, house ${g.house}`;
    const retro = g.retrograde ? (zh ? "，逆行" : ", retrograde") : "";
    lines.push(`${zh ? GRAHA_ZH[g.id] : GRAHA_EN[g.id]}${sep}${sign(g.rashi)} ${formatDegree(g.degree)}${house}${retro}`);
  }
  lines.push("");
  const moon = chart.grahas.find((g) => g.id === "moon")!;
  const nak = moon.nakshatra;
  lines.push(
    zh
      ? `命宿：${NAKSHATRA_SANSKRIT[nak.index]}（${NAKSHATRA_ZH[nak.index]}）第 ${nak.pada} 足`
      : `Janma Nakshatra: ${NAKSHATRA_SANSKRIT[nak.index]}, pada ${nak.pada}`,
  );
  const path = activeDashaPath(chart.dasha.periods, now).slice(0, 2);
  if (path.length > 0) {
    const text = path
      .map((p) => `${zh ? GRAHA_ZH[p.lord] : GRAHA_EN[p.lord]} ${DASHA_LEVEL[p.level - 1]}`)
      .join(" › ");
    lines.push(zh ? `現行 Dasha：${text}` : `Current Dasha: ${text}`);
  }
  const yogas = chart.yogas.filter((y) => y.matched).map((y) => YOGA_TEXT[y.rule].name);
  if (yogas.length > 0) lines.push(zh ? `成立的 Yoga：${yogas.join("、")}` : `Yogas: ${yogas.join(", ")}`);
  lines.push("");
  const node = chart.meta.node === "true";
  lines.push(
    zh
      ? `計算方式：歲差 ${AYANAMSA_LABEL[chart.meta.ayanamsa]}、${node ? "真實" : "平均"}交點、整宮制`
      : `Method: ${AYANAMSA_LABEL[chart.meta.ayanamsa]} ayanamsa, ${node ? "true" : "mean"} node, whole-sign houses`,
  );
  return lines.join("\n");
}

const COPIED_STYLES = ["fill", "stroke", "stroke-width", "font-size", "font-family", "font-weight", "font-style"];

/** 把畫面上的 SVG 連同實際套用的樣式輸出成 PNG */
async function renderPng(svg: SVGSVGElement, title: string, footer: string): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const originals = svg.querySelectorAll<SVGElement>("*");
  const copies = clone.querySelectorAll<SVGElement>("*");
  originals.forEach((el, i) => {
    const computed = getComputedStyle(el);
    const copy = copies[i];
    for (const prop of COPIED_STYLES) copy.style.setProperty(prop, computed.getPropertyValue(prop));
    for (const attr of ["class", "role", "tabindex", "aria-label", "aria-pressed"]) copy.removeAttribute(attr);
  });
  clone.querySelectorAll("title").forEach((t) => t.remove());
  clone.setAttribute("width", "900");
  clone.setAttribute("height", "900");

  const xml = new XMLSerializer().serializeToString(clone);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await image.decode();

  const body = getComputedStyle(document.body);
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 1120;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("這個瀏覽器無法產生圖片");
  ctx.fillStyle = body.backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = body.color;
  ctx.textAlign = "center";
  ctx.font = `600 40px ${body.fontFamily}`;
  ctx.fillText(title, 500, 72, 900);
  ctx.drawImage(image, 50, 110, 900, 900);
  ctx.globalAlpha = 0.7;
  ctx.font = `24px ${body.fontFamily}`;
  ctx.fillText(footer, 500, 1072, 900);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("圖片產生失敗"))), "image/png"),
  );
}

export function SharePanel({
  profile,
  chart,
  now,
  chartStyle,
  termDisplay,
}: {
  profile: Profile;
  chart: ChartFacts;
  now: number;
  chartStyle: ChartStyle;
  termDisplay: TermDisplay;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [lang, setLang] = useState<"zh" | "en">("zh");
  const [includeBirth, setIncludeBirth] = useState(false);
  const [status, setStatus] = useState("");

  const model = buildChartModel(chart, "d1", termDisplay);
  const text = summaryText(profile, chart, now, lang, includeBirth);
  const footer = `歲差 ${AYANAMSA_LABEL[chart.meta.ayanamsa]}・${chart.meta.node === "true" ? "真實" : "平均"}交點・整宮制`;

  async function downloadPng() {
    if (!svgRef.current) return;
    try {
      const blob = await renderPng(svgRef.current, `${profile.label}｜D1 Rashi`, footer);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${profile.label}-D1.png`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus("圖片已下載。");
    } catch (error) {
      setStatus(`無法產生圖片：${(error as Error).message}`);
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("文字摘要已複製。");
    } catch {
      setStatus("無法自動複製，請手動選取下方文字後複製。");
    }
  }

  return (
    <>
      <figure className="chart-box" style={{ maxInlineSize: "16rem", marginBlock: 0 }}>
        <ChartSvg
          svgRef={svgRef}
          chartStyle={chartStyle}
          refRashi={model.refRashi}
          items={model.items}
          termDisplay={termDisplay}
          title="要分享的 D1 Rashi 盤"
          centerLabel="D1 Rashi"
        />
      </figure>
      <p className="muted small">
        圖片只包含暱稱與盤面，不含出生日期、時間與地點。圖片與文字都在這台裝置上產生。
      </p>
      <div className="row">
        <button type="button" className="button primary" onClick={downloadPng} ref={autofocusRef}>
          下載圖片（PNG）
        </button>
      </div>

      <div className="row">
        <div className="segmented" role="group" aria-label="文字摘要的語言">
          <button type="button" aria-pressed={lang === "zh"} onClick={() => setLang("zh")}>
            中文
          </button>
          <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
            English
          </button>
        </div>
        <label className="row small">
          <input type="checkbox" checked={includeBirth} onChange={(e) => setIncludeBirth(e.target.checked)} />
          包含出生日期、時間與地點
        </label>
      </div>
      <textarea className="summary" readOnly value={text} aria-label="文字摘要" />
      <div className="row">
        <button type="button" className="button" onClick={copyText}>
          複製文字摘要
        </button>
        <form method="dialog" style={{ marginInlineStart: "auto" }}>
          <button className="button">關閉</button>
        </form>
      </div>
      <p className="muted small" role="status">
        {status}
      </p>
    </>
  );
}
