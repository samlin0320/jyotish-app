// SPDX-License-Identifier: AGPL-3.0-only
// 龍首盤（draconic chart）：整張本命盤轉到「北交點＝牡羊 0°」。
"use client";

import { useCallback } from "react";
import { formatZodiac } from "@/western/names";
import { KindPage, type KindComputation, type KindPageProps } from "@/components/western/kinds/KindPage";
import { computeDraconicChart, northNodeLongitude } from "@/western/kinds/draconic";

type ComputeContext = Parameters<KindPageProps["compute"]>[0];

export function DraconicView() {
  const compute = useCallback(({ natal, settings }: ComputeContext): KindComputation | null => {
    const chart = computeDraconicChart(natal, settings.orbs);
    if (!chart) return null;
    const node = northNodeLongitude(natal)!;
    return {
      chart,
      summary: <>整張盤往回轉了本命北交點的度數（{formatZodiac(node)}），轉完之後北交點落在牡羊 0°。</>,
    };
  }, []);

  return (
    <KindPage
      kind="draconic"
      title="龍首盤"
      needs={{ dual: true }}
      intro={
        <>
          龍首盤把黃道的起點從春分點換成北交點：每一點都減去本命北交點的度數，宮頭跟著一起轉。
          因為整張盤只是旋轉，任何兩點之間的夾角、每一點的落宮與所有相位都和本命盤相同，變的是星座與度數。
        </>
      }
      compute={compute}
    />
  );
}
