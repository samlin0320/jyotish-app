// SPDX-License-Identifier: AGPL-3.0-only
// 重置盤：出生那一刻完全不動，換一個地點重算宮頭與軸點（relocation chart）。
"use client";

import { useCallback } from "react";
import { KindPage, type KindComputation, type KindPageProps } from "@/components/western/kinds/KindPage";
import { computeRelocationChart } from "@/western/kinds/place";

type ComputeContext = Parameters<KindPageProps["compute"]>[0];

export function RelocationView() {
  const compute = useCallback(
    ({ profile, place, settings, eph }: ComputeContext): KindComputation => ({
      chart: computeRelocationChart(profile.birth, place, settings, eph),
      summary: <>行星度數與本命盤完全相同，只有宮頭、軸點與日出日落跟著地點改變。</>,
    }),
    [],
  );

  return (
    <KindPage
      kind="relocation"
      needs={{ place: "重置地點" }}
      intro={
        <>
          重置盤把同一個出生時刻搬到另一個地點來看：行星在黃道上的位置不會變，
          會變的是上升、天頂與十二宮頭。常用來看「搬到某個城市之後，本命的能量落在哪些宮位」。
        </>
      }
      compute={compute}
    />
  );
}
