// SPDX-License-Identifier: AGPL-3.0-only
// 天象盤：指定時刻、指定地點的一張天空盤，不以本命為底。
"use client";

import { useCallback } from "react";
import { formatDateTime } from "@/lib/format";
import { KindPage, type KindComputation, type KindPageProps } from "@/components/western/kinds/KindPage";
import { computeSkyChart } from "@/western/kinds/place";

type ComputeContext = Parameters<KindPageProps["compute"]>[0];

export function SkyView() {
  const compute = useCallback(
    ({ moment, place, settings, eph }: ComputeContext): KindComputation => ({
      chart: computeSkyChart(moment, place, settings, eph),
      summary: (
        <>
          這一刻的天空：{formatDateTime(moment, place.tzId)}（{place.tzId}）。
        </>
      ),
    }),
    [],
  );

  return (
    <KindPage
      kind="sky"
      needs={{ moment: true, place: "天象地點" }}
      intro={
        <>
          天象盤畫的是某個時刻、某個地點天上的實際星象，和本命盤無關：上升與宮頭由地點與時刻決定。
          預設是現在、這張命盤的出生地，兩者都可以改。
        </>
      }
      compute={compute}
    />
  );
}
