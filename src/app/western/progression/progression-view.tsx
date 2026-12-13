// SPDX-License-Identifier: AGPL-3.0-only
// 推運盤：次限盤（一日抵一回歸年）與三限盤（一日抵一恆星月）共用這一頁，用查詢參數 mode 區分。
"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { julianDayToUtc } from "@/core/time";
import { formatDateTime } from "@/lib/format";
import { KindPage, type KindComputation, type KindPageProps } from "@/components/western/kinds/KindPage";
import { computeProgressedChart, type ProgressionId } from "@/western/kinds/progressed";

type ComputeContext = Parameters<KindPageProps["compute"]>[0];

const TEXT: Record<ProgressionId, { label: string; unit: string; intro: string }> = {
  secondary: {
    label: "次限盤",
    unit: "一回歸年（365.2422 日）",
    intro:
      "次限盤（二次推運）用「一日抵一年」：出生後第 N 天的星空代表人生的第 N 年。走得最慢，推運太陽一年只動約一度。",
  },
  tertiary: {
    label: "三限盤",
    unit: "一個恆星月（27.321661 日）",
    intro:
      "三限盤用「一日抵一個恆星月」：速度大約是次限盤的十三倍，適合看一兩年內的變化。月長取恆星月，不是朔望月。",
  },
};

export function ProgressionView() {
  const params = useSearchParams();
  const mode: ProgressionId = params.get("mode") === "tertiary" ? "tertiary" : "secondary";
  const text = TEXT[mode];

  const compute = useCallback(
    ({ natal, profile, settings, eph, moment }: ComputeContext): KindComputation | null => {
      const result = computeProgressedChart(
        {
          natal,
          latitude: profile.birth.latitude,
          longitude: profile.birth.longitude,
          targetUtc: moment,
          progression: mode,
          settings,
          orbs: settings.orbs,
        },
        eph,
      );
      const sourceUtc = julianDayToUtc(result.sourceJulianDay);
      return {
        chart: result.chart,
        summary: (
          <>
            推進了 {result.days.toFixed(3)} 個推運日（一個推運日 ＝ {TEXT[mode].unit}）；
            星體取自出生後第 {result.days.toFixed(2)} 天，也就是 {formatDateTime(sourceUtc, profile.birth.tzId)}。
            軸點用 Naibod 日率（每個推運日 0.985647°）推進赤經天頂，再以出生地緯度重算十二宮。
          </>
        ),
      };
    },
    [mode],
  );

  return (
    <KindPage
      kind={mode}
      title={text.label}
      needs={{ moment: true, dual: true }}
      intro={<>{text.intro}</>}
      compute={compute}
    />
  );
}
