// SPDX-License-Identifier: AGPL-3.0-only
// 日弧盤：把本命所有點一起加上「次限推運太陽走過的度數」，宮頭沿用本命盤。
"use client";

import { useCallback } from "react";
import { KindPage, type KindComputation, type KindPageProps } from "@/components/western/kinds/KindPage";
import { computeSolarArcChart } from "@/western/kinds/solarArc";

type ComputeContext = Parameters<KindPageProps["compute"]>[0];

export function SolarArcView() {
  const compute = useCallback(
    ({ natal, settings, eph, moment }: ComputeContext): KindComputation | null => {
      const result = computeSolarArcChart({ natal, targetUtc: moment, settings, orbs: settings.orbs }, eph);
      if (!result) return null;
      return {
        chart: result.chart,
        summary: (
          <>
            太陽弧 {result.arc.toFixed(3)}°（約 {(result.arc / 30).toFixed(2)} 個星座），
            由 {result.days.toFixed(2)} 個推運日的次限太陽減去本命太陽得到；
            所有點都加上同一個度數，宮頭沿用本命盤。
          </>
        ),
      };
    },
    [],
  );

  return (
    <KindPage
      kind="solarArc"
      title="日弧盤"
      needs={{ moment: true, dual: true }}
      intro={
        <>
          日弧盤（solar arc directions）把本命盤的每一個點一起往前推同一個度數，這個度數就是次限推運太陽走過的距離，
          大約一年一度。因為整張盤等量平移，點與點之間的相位不變，看的是它們和本命盤之間的相位。
        </>
      }
      compute={compute}
    />
  );
}
