// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import type { GrahaId, GrahaPosition } from "@/core/types";
import { charaKarakas, chartDegree, chartKindLabel, chartKindShort, vargaOf } from "./chartItems";

/** 只帶排指標星需要的欄位 */
function graha(id: GrahaId, degree: number): GrahaPosition {
  return { id, degree } as GrahaPosition;
}

// 虛構的度數：水星最大，火星最小；羅睺 12° → 倒著算是 18°
const GRAHAS = [
  graha("sun", 5.9),
  graha("moon", 16.5),
  graha("mars", 0.5),
  graha("mercury", 23.6),
  graha("jupiter", 3.8),
  graha("venus", 19.8),
  graha("saturn", 1.2),
  graha("rahu", 12),
  graha("ketu", 12),
];

describe("charaKarakas", () => {
  it("預設八個指標星，羅睺從星座尾端倒著算", () => {
    expect(charaKarakas(GRAHAS)).toEqual({
      mercury: "Ak",
      venus: "Amk",
      rahu: "Bk",
      moon: "Mk",
      sun: "Pik",
      jupiter: "Pk",
      saturn: "Gk",
      mars: "Dk",
    });
  });

  it("羅睺照一般算時，排名跟著改變", () => {
    const k = charaKarakas(GRAHAS, { rahu: "direct" });
    expect(k.moon).toBe("Bk");
    expect(k.rahu).toBe("Mk");
  });

  it("不考慮北交點時只有七個，沒有 Pik", () => {
    const k = charaKarakas(GRAHAS, { scheme: "7" });
    expect(k).toEqual({
      mercury: "Ak",
      venus: "Amk",
      moon: "Bk",
      sun: "Mk",
      jupiter: "Pk",
      saturn: "Gk",
      mars: "Dk",
    });
  });

  it("計都永遠不列入", () => {
    expect(charaKarakas(GRAHAS).ketu).toBeUndefined();
    expect(charaKarakas(GRAHAS, { scheme: "7" }).ketu).toBeUndefined();
  });
});

describe("盤種名稱與度數格式", () => {
  it("短名稱與完整名稱", () => {
    expect(chartKindShort("d1")).toBe("Rasi");
    expect(chartKindShort("moon")).toBe("Mo");
    expect(chartKindShort("d60")).toBe("D60");
    expect(chartKindLabel("d9")).toBe("D9 Navamsa");
    expect(vargaOf("moon")).toBe(1);
    expect(vargaOf("d150")).toBe(150);
  });

  it("盤面上的度數不補零、不進位", () => {
    expect(chartDegree(7.19)).toBe("7°11′");
    expect(chartDegree(0.5666)).toBe("0°33′");
    expect(chartDegree(16)).toBe("16°00′");
  });
});
