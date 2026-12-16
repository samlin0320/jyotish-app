// SPDX-License-Identifier: AGPL-3.0-only
// 匯出：把命盤資料拆成一塊一塊的純文字，勾選後複製（適合貼給語言模型或自己留存），
// 或用瀏覽器的列印功能存成 PDF。全部在裝置上產生，不經過伺服器。
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChartSvg } from "@/components/ChartSvg";
import { loadShadbalaSwe, runShadbala, type ShadbalaRun } from "@/core/jyotish/shadbala-astro";
import { chartSpecialPoints, chartUpagrahas, type SpecialOptions } from "@/core/jyotish/specialChart";
import { loadSpecialAstro } from "@/core/jyotish/specialSunrise";
import type { ChartFacts } from "@/core/types";
import { buildChartModel } from "@/lib/chartItems";
import { validDashaStart, validDashaSystem } from "@/lib/dashaView";
import {
  COMMON_EXPORT_BLOCKS,
  DEFAULT_EXPORT_BLOCKS,
  TECHNIQUE_EXPORT_BLOCKS,
  buildExportBlocks,
  isChartExportBlock,
  joinExportBlocks,
  type ExportSpecial,
} from "@/lib/exportText";
import type { ChartStyle, Prefs, Profile } from "@/lib/storage";

export interface ExportPanelProps {
  profile: Profile;
  chart: ChartFacts;
  now: number;
  chartStyle: ChartStyle;
  prefs: Prefs;
}

/** 列印時加在 <html> 上的類別：樣式表靠它只印出匯出用的那一頁 */
const PRINTING_CLASS = "printing-export";

function endPrinting() {
  document.documentElement.classList.remove(PRINTING_CLASS);
  window.removeEventListener("afterprint", endPrinting);
}

export function ExportPanel({ profile, chart, now, chartStyle, prefs }: ExportPanelProps) {
  const [includeBirth, setIncludeBirth] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(DEFAULT_EXPORT_BLOCKS));
  const [status, setStatus] = useState("");
  const [loaded, setLoaded] = useState<{ key: string; data: ExportSpecial | null } | null>(null);
  const [strength, setStrength] = useState<{ key: string; run: ShadbalaRun | null } | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // 虛星與特殊點要用到日出日落：先載入星曆算好，用的是「虛星」「特殊點」分頁同一組設定
  const { latitude, longitude, tzId } = profile.birth;
  const specialOptions: Required<SpecialOptions> = {
    refraction: prefs.sunriseRefraction,
    lagnaSunRef: prefs.lagnaSunRef,
    pranapadaSunRef: prefs.pranapadaSunRef,
    kalaMoments: prefs.kalaMoments,
    comboPoint: prefs.comboPoint,
  };
  const metaKey = [chart.meta.julianDay, chart.meta.zodiac, chart.meta.ayanamsa, chart.meta.ayanamsaApplied, chart.meta.node, chart.meta.positions].join("|");
  const specialKey = [metaKey, latitude, longitude, chart.lagna ? "t" : "n", prefs.sunriseMode, JSON.stringify(specialOptions), prefs.varnadaBasis].join("|");
  useEffect(() => {
    let cancelled = false;
    loadSpecialAstro()
      .then((astro) => {
        if (cancelled) return;
        const upagrahas = chartUpagrahas(chart, latitude, longitude, prefs.sunriseMode, "eightfold", astro, specialOptions);
        const points = chartSpecialPoints(chart, latitude, longitude, prefs.sunriseMode, astro, specialOptions);
        setLoaded({ key: specialKey, data: { upagrahas, points, varnadaBasis: prefs.varnadaBasis } });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key: specialKey, data: null });
      });
    return () => {
      cancelled = true;
    };
    // specialKey 已經涵蓋 chart 與偏好設定裡會影響結果的欄位
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specialKey]);
  const special = loaded && loaded.key === specialKey ? loaded.data : null;

  // Shadbala 也要先載入星曆；算不出來時，用到它的區塊會寫說明文字
  const strengthKey = [metaKey, latitude, longitude, tzId, chart.lagna ? "t" : "n"].join("|");
  useEffect(() => {
    let cancelled = false;
    loadShadbalaSwe("/swisseph.wasm")
      .then((swe) => {
        if (!cancelled) setStrength({ key: strengthKey, run: runShadbala(swe, chart, { latitude, longitude, tzId }) });
      })
      .catch(() => {
        if (!cancelled) setStrength({ key: strengthKey, run: null });
      });
    return () => {
      cancelled = true;
    };
    // strengthKey 已經涵蓋 chart 裡會影響結果的欄位
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strengthKey]);
  const shadbala = strength && strength.key === strengthKey ? strength.run : null;

  const blocks = useMemo(
    () =>
      buildExportBlocks(profile, chart, {
        includeBirth,
        now,
        vargaMethods: prefs.vargaMethods,
        nadiamsaNaming: prefs.nadiamsaNaming,
        dashaSystem: validDashaSystem(prefs.dashaSystem),
        dashaStart: validDashaStart(prefs.dashaStart),
        karaka: { scheme: prefs.karakaScheme, rahu: prefs.rahuKaraka },
        rashiDasha: prefs.rashiDasha,
        special,
        shadbala,
        bhava: prefs,
      }),
    // prefs 整個放進來：Bhava 盤的幾個設定也會影響內容
    [profile, chart, includeBirth, now, prefs, special, shadbala],
  );
  const text = joinExportBlocks(blocks, selected);
  const chosen = blocks.filter((b) => selected.has(b.id));
  const model = buildChartModel(chart, "d1", prefs.termDisplay);

  // 有些瀏覽器不會發出 afterprint：對話框關掉時一併收尾，免得之後列印其他頁面變成空白
  useEffect(() => endPrinting, []);

  const choose = (next: ReadonlySet<string>) => {
    setStatus("");
    setSelected(next);
  };
  const toggle = (id: string) => {
    setStatus("");
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`已複製 ${chosen.length} 塊，共 ${text.length} 字。`);
    } catch {
      textRef.current?.select();
      setStatus("無法自動複製，下方文字已全選，請手動複製。");
    }
  }

  function printPdf() {
    document.documentElement.classList.add(PRINTING_CLASS);
    window.addEventListener("afterprint", endPrinting);
    window.print();
  }

  return (
    <>
      <p className="muted small">
        勾選需要的區塊後複製純文字，或列印成 PDF。文字是資料表，不含解讀；貼給語言模型時用純文字通常比 PDF 穩定。內容都在這台裝置上產生。
      </p>
      <label className="row small">
        <input
          type="checkbox"
          checked={includeBirth}
          onChange={(e) => {
            setStatus("");
            setIncludeBirth(e.target.checked);
          }}
        />
        包含出生日期、時間與地點
      </label>
      <p className="muted small">不勾選時不會寫出這三項與歲差的數值；但命盤名稱一定會寫出，大運的起訖日期和行星位置本身也仍然可以推回大致的出生時間。</p>
      <div className="row">
        <button type="button" className="pill" onClick={() => choose(new Set(blocks.map((b) => b.id)))}>
          全選
        </button>
        <button type="button" className="pill" onClick={() => choose(new Set())}>
          全部取消
        </button>
        <button type="button" className="pill" onClick={() => choose(new Set(COMMON_EXPORT_BLOCKS))}>
          常用
        </button>
        <button type="button" className="pill" onClick={() => choose(new Set(blocks.filter((b) => isChartExportBlock(b.id)).map((b) => b.id)))}>
          全部分盤
        </button>
        <button type="button" className="pill" onClick={() => choose(new Set(TECHNIQUE_EXPORT_BLOCKS))}>
          僅技法
        </button>
        <span className="muted small">
          共 {blocks.length} 塊，已選 {chosen.length} 塊・{text.length} 字
        </span>
      </div>
      <ul className="export-blocks" aria-label="要匯出的區塊">
        {blocks.map((b) => (
          <li key={b.id}>
            <label>
              <input type="checkbox" checked={selected.has(b.id)} onChange={() => toggle(b.id)} />
              <span>{b.title}</span>
              <span className="muted small">{b.text.length} 字</span>
            </label>
          </li>
        ))}
      </ul>
      <textarea ref={textRef} className="summary" readOnly value={text} aria-label="匯出的純文字" />
      <div className="row">
        <button type="button" className="button primary" onClick={copyText} disabled={chosen.length === 0}>
          複製選取的 {chosen.length} 塊
        </button>
        <button type="button" className="button" onClick={printPdf} disabled={chosen.length === 0}>
          列印／存成 PDF
        </button>
        <form method="dialog" style={{ marginInlineStart: "auto" }}>
          <button className="button">關閉</button>
        </form>
      </div>
      <p className="muted small">存成 PDF：按「列印／存成 PDF」後，在列印視窗的印表機選「另存為 PDF」。</p>
      <p className="muted small" role="status">
        {status}
      </p>
      {createPortal(
        <div className="print-sheet" aria-hidden="true">
          <h1>{profile.label}｜Jyotish 命盤資料</h1>
          <div className="print-chart">
            <ChartSvg
              chartStyle={chartStyle}
              refRashi={model.refRashi}
              items={model.items}
              termDisplay={prefs.termDisplay}
              title="D1 Rashi 盤"
              centerLabel="D1 Rashi"
            />
          </div>
          {chosen.map((b) => (
            <section key={b.id}>
              <h2>{b.title}</h2>
              <pre>{b.text.split("\n").slice(1).join("\n")}</pre>
            </section>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
