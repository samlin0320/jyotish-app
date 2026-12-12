// SPDX-License-Identifier: AGPL-3.0-only
// 盤面上的特殊點標記：AL、UL（Arudha）、HL、GL、SL、IL（特殊上升）、gl、mn（Gulika、Maandi）。
// 只在以本命星座排的盤（Rasi、月亮盤）上標示。
"use client";

import { useEffect, useState } from "react";
import type { ChartItem } from "@/components/ChartSvg";
import { computeArudhas } from "@/core/jyotish/arudha";
import { chartSpecialPoints, chartUpagrahas, type SpecialOptions } from "@/core/jyotish/specialChart";
import { loadSpecialAstro, type SunriseMode } from "@/core/jyotish/specialSunrise";
import type { ChartFacts, GrahaId } from "@/core/types";
import { rashiOf } from "@/core/zodiac";
import { RASHI_ZH } from "@/lib/names";

const SPECIAL_LABEL: Record<string, string> = { horaLagna: "HL", ghatiLagna: "GL", sreeLagna: "SL", induLagna: "IL" };
const UPAGRAHA_LABEL: Record<string, string> = { gulika: "gl", mandi: "mn" };
const FULL_NAME: Record<string, string> = {
  AL: "Arudha Lagna",
  UL: "Upapada Lagna",
  HL: "Hora Lagna",
  GL: "Ghati Lagna",
  SL: "Sree Lagna",
  IL: "Indu Lagna",
  gl: "Gulika",
  mn: "Maandi",
};

const point = (text: string, rashi: number): ChartItem => ({
  key: `pt-${text}`,
  rashi,
  text,
  kind: "point",
  ariaLabel: `${FULL_NAME[text]}，${RASHI_ZH[rashi]}`,
  selectable: false,
});

/** 由本命盤算出要標在盤上的特殊點；出生時間不明時沒有 */
export function useChartPoints(
  chart: ChartFacts | null,
  latitude: number,
  longitude: number,
  enabled: boolean,
  mode: SunriseMode,
  /** 日月升落與特殊點的演算法選項；optionsKey 是它的字串化，內容變了才重算 */
  options: SpecialOptions,
  optionsKey: string,
): ChartItem[] {
  const key =
    chart && enabled && chart.lagna
      ? `${chart.meta.julianDay}:${chart.lagna.longitude}:${latitude}:${longitude}:${mode}:${optionsKey}`
      : null;
  const [loaded, setLoaded] = useState<{ key: string; items: ChartItem[] } | null>(null);

  useEffect(() => {
    if (!chart || !chart.lagna || !key) return;
    let cancelled = false;
    const grahaRashi: Partial<Record<GrahaId, number>> = {};
    for (const g of chart.grahas) grahaRashi[g.id] = g.rashi;
    const items: ChartItem[] = computeArudhas(chart.lagna.rashi, grahaRashi)
      .filter((a) => a.key === "AL" || a.key === "UL")
      .map((a) => point(a.key, a.rashi));
    loadSpecialAstro()
      .then((astro) => {
        if (cancelled) return;
        const special = chartSpecialPoints(chart, latitude, longitude, mode, astro, options);
        for (const p of special?.points ?? []) {
          const label = SPECIAL_LABEL[p.key];
          if (label) items.push(point(label, rashiOf(p.longitude)));
        }
        // Gulika、Maandi 用和「虛星」分頁預設相同的八段排法
        for (const u of chartUpagrahas(chart, latitude, longitude, mode, "eightfold", astro, options).items) {
          const label = UPAGRAHA_LABEL[u.key];
          if (label) items.push(point(label, rashiOf(u.longitude)));
        }
        setLoaded({ key, items });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, items });
      });
    return () => {
      cancelled = true;
    };
    // options 的內容已經算進 key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart, key, latitude, longitude, mode]);

  return key && loaded?.key === key ? loaded.items : [];
}
