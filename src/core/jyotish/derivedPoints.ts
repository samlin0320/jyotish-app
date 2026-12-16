// SPDX-License-Identifier: AGPL-3.0-only
// 由 Yogi 點、Avayogi 點再推出來的三顆星。純函式。
// 兩個點本身的黃經（Yogi 點 = 太陽 + 月亮 + 93°20′，Avayogi 點 = Yogi 點 + 186°40′）在 specialPoints.ts 算。
//
// 通行的定義（H. R. Seshadri Iyer《New Techniques of Prediction》的 Yogi／Avayogi）：
//   Yogi 星          = Yogi 點所在月宿的宿主
//   Avayogi 星       = Avayogi 點所在月宿的宿主
//   Duplicate Yogi   = Yogi 點所在星座的主星（七曜主星：天蠍歸火星、水瓶歸土星）
import { RASHI_LORDS } from "../constants";
import type { GrahaId } from "../types";
import { nakshatraOf, rashiOf } from "../zodiac";

export interface YogiGrahas {
  yogi: GrahaId;
  avayogi: GrahaId;
  duplicateYogi: GrahaId;
}

/**
 * @param yogiPoint Yogi 點的恆星黃經
 * @param avayogiPoint Avayogi 點的恆星黃經
 */
export function yogiGrahas(yogiPoint: number, avayogiPoint: number): YogiGrahas {
  return {
    yogi: nakshatraOf(yogiPoint).lord,
    avayogi: nakshatraOf(avayogiPoint).lord,
    duplicateYogi: RASHI_LORDS[rashiOf(yogiPoint)],
  };
}
