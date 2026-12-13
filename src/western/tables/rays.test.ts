// SPDX-License-Identifier: AGPL-3.0-only
// 光線（圍攻、傳遞光線、收集光線）的單元測試。位置與速度都是虛構的數值。
import { describe, expect, it } from "vitest";
import { DEFAULT_ORBS } from "@/western/constants";
import type { Orbs, PlanetId } from "@/western/types";
import {
  FIXED_BESIEGE_ORB,
  besiegeOrbs,
  besiegements,
  collections,
  rayBodies,
  rayReport,
  rayToward,
  translations,
  type RayInput,
} from "./rays";

const ORBS: Orbs = DEFAULT_ORBS;
const body = (id: PlanetId, longitude: number, speed: number): RayInput => ({ id, longitude, speed });

describe("參與的星體與容許度", () => {
  const all: RayInput[] = [
    body("pluto", 10, 0.01),
    body("sun", 20, 1),
    body("uranus", 30, 0.05),
    body("moon", 40, 13),
  ];

  it("七主星不含天王星之後的三顆，順序固定", () => {
    expect(rayBodies(all, "classical7").map((p) => p.id)).toEqual(["sun", "moon"]);
    expect(rayBodies(all, "planets10").map((p) => p.id)).toEqual(["sun", "moon", "uranus", "pluto"]);
  });

  it("固定 5 度模式把每一種相位的容許度都換成 5", () => {
    expect(besiegeOrbs("aspect", ORBS)).toBe(ORBS);
    const fixed = besiegeOrbs("fixed5", ORBS);
    expect(Object.values(fixed).every((v) => v === FIXED_BESIEGE_ORB)).toBe(true);
    expect(fixed.conjunction).not.toBe(ORBS.conjunction);
  });
});

describe("光線投射的位置", () => {
  it("六分相的光線落在投射者的 ±60°，取離目標近的那一側", () => {
    const source = body("saturn", 42.44, 0.08);
    const target = body("mercury", 341.63, -1.04);
    const ray = rayToward(source, target, ORBS);
    expect(ray).not.toBeNull();
    expect(ray!.type).toBe("sextile");
    // 42.44 − 60 = −17.56 → 342.44，落在目標之後
    expect(ray!.longitude).toBeCloseTo(342.44, 2);
    expect(ray!.offset).toBeGreaterThan(0);
  });

  it("合相的光線就落在投射者身上", () => {
    const ray = rayToward(body("sun", 341.06, 1), body("mercury", 341.63, -1.04), ORBS);
    expect(ray!.type).toBe("conjunction");
    expect(ray!.longitude).toBeCloseTo(341.06, 2);
    expect(ray!.offset).toBeLessThan(0);
  });

  it("沒有相位就沒有光線", () => {
    expect(rayToward(body("venus", 20, 1.2), body("mercury", 341.63, -1.04), ORBS)).toBeNull();
  });
});

describe("圍攻", () => {
  it("前後各有一道光線才算被圍攻", () => {
    const target = body("mercury", 341.63, -1.04);
    const after = body("saturn", 42.44, 0.08); // 光線在 342.44
    const before = body("sun", 341.06, 1); // 光線在 341.06
    const rows = besiegements([target, after, before], ORBS);
    const onTarget = rows.filter((r) => r.target === "mercury");
    expect(onTarget).toHaveLength(1);
    expect(onTarget[0].after.id).toBe("saturn");
    expect(onTarget[0].before.id).toBe("sun");
  });

  it("兩道光線都在同一側就不算圍攻", () => {
    const target = body("mercury", 341.63, -1.04);
    const after1 = body("saturn", 42.44, 0.08); // 342.44
    const after2 = body("moon", 285.66, 13); // 345.66
    const rows = besiegements([target, after1, after2], ORBS).filter((r) => r.target === "mercury");
    expect(rows).toHaveLength(0);
  });

  it("前後各有兩道時，每一種組合都算一列", () => {
    const target = body("saturn", 42.44, 0.08);
    const points = [
      target,
      body("moon", 285.66, 13), // 三分，光線在 45.66（之後）
      body("venus", 315.01, 1.2), // 四分，光線在 45.01（之後）
      body("sun", 341.06, 1), // 六分，光線在 41.06（之前）
      body("mercury", 341.63, -1.04), // 六分，光線在 41.63（之前）
    ];
    const rows = besiegements(points, ORBS).filter((r) => r.target === "saturn");
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => `${r.after.id}-${r.before.id}`)).toEqual([
      "moon-sun",
      "moon-mercury",
      "venus-sun",
      "venus-mercury",
    ]);
  });
});

describe("傳遞光線與收集光線", () => {
  // 月亮走得最快：正在離開與木星的三分，同時正在接近與土星的六分
  const moon = body("moon", 122, 13);
  const jupiter = body("jupiter", 0, 0.1);
  const saturn = body("saturn", 184, 0.03);

  it("快的星把光線從離開的一方帶向接近的一方", () => {
    const rows = translations([moon, jupiter, saturn], ORBS);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ by: "moon", from: "jupiter", to: "saturn", fromAspect: "trine", toAspect: "sextile" });
  });

  it("中間那顆比兩端慢時不算傳遞", () => {
    // 把月亮換成一顆慢星，幾何關係不變，只是速度最慢
    const slow = body("saturn", 122, 0.01);
    const fastA = body("moon", 0, 13);
    const fastB = body("venus", 184, 1.2);
    expect(translations([slow, fastA, fastB], ORBS).filter((r) => r.by === "saturn")).toHaveLength(0);
  });

  it("兩顆以上的星同時接近同一顆，那一顆就收集了光線", () => {
    const collector = body("saturn", 0, 0.03);
    const fromA = body("moon", 356, 13);
    const fromB = body("venus", 266.5, 1.2);
    const rows = collections([collector, fromA, fromB], ORBS);
    const hit = rows.find((r) => r.to === "saturn");
    expect(hit).toBeDefined();
    expect(hit!.from.sort()).toEqual(["moon", "venus"]);
  });

  it("只有一顆星接近時不算收集", () => {
    const collector = body("saturn", 0, 0.03);
    const fromA = body("moon", 356, 13);
    expect(collections([collector, fromA], ORBS).filter((r) => r.to === "saturn")).toHaveLength(0);
  });

  it("rayReport 會先依選項篩掉不參與的星體", () => {
    const points = [body("sun", 341.06, 1), body("mercury", 341.63, -1.04), body("pluto", 341.5, 0.01)];
    const ten = rayReport(points, ORBS, "planets10", "aspect");
    const seven = rayReport(points, ORBS, "classical7", "aspect");
    expect(ten.besiegements.length).toBeGreaterThan(seven.besiegements.length);
    expect(seven.besiegements.every((r) => r.after.id !== "pluto" && r.before.id !== "pluto")).toBe(true);
  });
});
