// SPDX-License-Identifier: AGPL-3.0-only
// 中點的測試：近中點取法、90 度盤、中點樹。
import { describe, expect, it } from "vitest";
import type { PointId } from "@/western/types";
import { allMidpoints, dial90, dialSeparation, midpointHits, midpointOf, midpointTree, midpointsNear } from "./midpoints";

const POINTS: { id: PointId; longitude: number }[] = [
  { id: "sun", longitude: 0 },
  { id: "mars", longitude: 10 },
  { id: "moon", longitude: 20 },
  { id: "venus", longitude: 100 },
];

describe("近中點", () => {
  it("取較短那一段弧的正中央", () => {
    expect(midpointOf(10, 20)).toBeCloseTo(15, 10);
    expect(midpointOf(20, 10)).toBeCloseTo(15, 10);
  });

  it("跨越 0 度時也取近的那一邊", () => {
    expect(midpointOf(350, 10)).toBeCloseTo(0, 10);
    expect(midpointOf(10, 350)).toBeCloseTo(0, 10);
    expect(midpointOf(355, 5)).toBeCloseTo(0, 10);
  });

  it("剛好對分相時兩個中點等距，取往前的那一個", () => {
    // 這是唯一沒有「較短弧」的情況：0° 與 180° 的中點可以是 90° 也可以是 270°
    expect(midpointOf(0, 180)).toBeCloseTo(90, 10);
    expect(midpointOf(180, 0)).toBeCloseTo(270, 10);
  });

  it("中點與對面中點相差 180 度", () => {
    const list = allMidpoints(POINTS);
    for (const m of list) {
      expect(Math.abs(m.opposite - m.longitude)).toBeCloseTo(180, 6);
    }
  });

  it("n 個點有 n(n−1)/2 個中點", () => {
    expect(allMidpoints(POINTS)).toHaveLength(6);
    expect(allMidpoints(POINTS.slice(0, 2))).toHaveLength(1);
    expect(allMidpoints([])).toHaveLength(0);
  });

  it("星座與度數跟著中點的黃經", () => {
    const list = allMidpoints([
      { id: "sun", longitude: 25 },
      { id: "moon", longitude: 45 },
    ]);
    expect(list[0].longitude).toBeCloseTo(35, 10);
    expect(list[0].sign).toBe(1); // 金牛座
    expect(list[0].degree).toBeCloseTo(5, 10);
  });
});

describe("90 度盤", () => {
  it("黃經對 90 取餘數，合刑沖落在同一點", () => {
    expect(dial90(10)).toBeCloseTo(10, 10);
    expect(dial90(100)).toBeCloseTo(10, 10);
    expect(dial90(190)).toBeCloseTo(10, 10);
    expect(dial90(280)).toBeCloseTo(10, 10);
    expect(dial90(370)).toBeCloseTo(10, 10);
  });

  it("盤上的距離最多 45 度，會繞回來", () => {
    expect(dialSeparation(1, 91)).toBeCloseTo(0, 10);
    expect(dialSeparation(1, 89)).toBeCloseTo(2, 10);
    expect(dialSeparation(0, 45)).toBeCloseTo(45, 10);
    expect(dialSeparation(0, 46)).toBeCloseTo(44, 10);
  });
});

describe("中點樹", () => {
  const midpoints = allMidpoints(POINTS);

  it("找出落在中點上的星體", () => {
    const hits = midpointHits(POINTS, midpoints, 1, false);
    // 火星 10° 剛好是太陽 0° 與月亮 20° 的中點
    const hit = hits.find((h) => h.point === "mars");
    expect(hit?.midpoint.a).toBe("sun");
    expect(hit?.midpoint.b).toBe("moon");
    expect(hit?.relation).toBe("conjunction");
    expect(hit?.orb).toBeCloseTo(0, 10);
  });

  it("不把含有自己的中點算進自己的樹", () => {
    for (const hit of midpointHits(POINTS, midpoints, 10)) {
      expect(hit.midpoint.a).not.toBe(hit.point);
      expect(hit.midpoint.b).not.toBe(hit.point);
    }
  });

  it("90 度盤會多算四分相，關掉就只剩合與沖", () => {
    const withDial = midpointTree("venus", POINTS, midpoints, 1, true);
    expect(withDial.some((h) => h.relation === "square")).toBe(true);
    const withoutDial = midpointTree("venus", POINTS, midpoints, 1, false);
    expect(withoutDial.every((h) => h.relation !== "square")).toBe(true);
  });

  it("對面的中點算成對分相", () => {
    const points: { id: PointId; longitude: number }[] = [
      { id: "sun", longitude: 0 },
      { id: "moon", longitude: 20 },
      { id: "saturn", longitude: 190 },
    ];
    const hits = midpointHits(points, allMidpoints(points), 1, false);
    const hit = hits.find((h) => h.point === "saturn" && h.midpoint.a === "sun" && h.midpoint.b === "moon");
    expect(hit?.relation).toBe("opposition");
    expect(hit?.orb).toBeCloseTo(0, 10);
  });

  it("容許度外就不算，差距小的排前面", () => {
    expect(midpointTree("mars", POINTS, midpoints, 0.5, false)).toHaveLength(1);
    const wide = midpointTree("mars", POINTS, midpoints, 45, false);
    expect(wide.length).toBeGreaterThan(1);
    for (let i = 1; i < wide.length; i += 1) {
      expect(wide[i].orb).toBeGreaterThanOrEqual(wide[i - 1].orb);
    }
  });

  it("可以查任一個度數附近的中點", () => {
    const near = midpointsNear(10, midpoints, 1, false);
    expect(near.map((h) => [h.midpoint.a, h.midpoint.b])).toContainEqual(["sun", "moon"]);
  });
});
