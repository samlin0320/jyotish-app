// SPDX-License-Identifier: AGPL-3.0-only
// 90 度盤的測試。基準值是 90 度盤本身的定義（合、刑、沖在盤上重疊；45° 一族是間接接觸），
// 不是從別的軟體抄來的數字。出生資料都是虛構的。
import { describe, expect, it } from "vitest";
import { dial90 } from "@/western/classical/midpoints";
import type { PointId } from "@/western/types";
import {
  DEFAULT_AXIS_ORB,
  INDIRECT_OFFSET,
  classifyContact,
  dialSignedOffset,
  formulaContacts,
  midpointContacts,
  pointContacts,
} from "./dial";

const at = (id: PointId, longitude: number) => ({ id, longitude });

describe("90 度盤上的差距", () => {
  it("相隔 90°、180°、270° 在盤上是同一點", () => {
    for (const offset of [0, 90, 180, 270]) {
      expect(dialSignedOffset(10, 10 + offset)).toBeCloseTo(0, 9);
    }
  });

  it("差距折到 −45 到 45 之間", () => {
    expect(dialSignedOffset(10, 20)).toBeCloseTo(10, 9);
    expect(dialSignedOffset(10, 0)).toBeCloseTo(-10, 9);
    // 盤上相隔 50° 其實是另一邊的 40°
    expect(dialSignedOffset(10, 60)).toBeCloseTo(-40, 9);
  });
});

describe("接觸的判定", () => {
  const ORB = DEFAULT_AXIS_ORB; // 30′

  it("落在軸上是直接接觸，差距帶正負號", () => {
    const before = classifyContact(50, 49.8, ORB);
    expect(before).toEqual({ kind: "direct", offset: expect.closeTo(-0.2, 9) });
    const after = classifyContact(50, 50.3, ORB);
    expect(after?.kind).toBe("direct");
    expect(after?.offset).toBeCloseTo(0.3, 9);
  });

  it("落在軸加 45° 上是 45° 間接接觸", () => {
    const hit = classifyContact(50, 50 + INDIRECT_OFFSET - 0.2, ORB);
    expect(hit?.kind).toBe("indirect45");
    expect(hit?.offset).toBeCloseTo(-0.2, 9);
  });

  it("軸減 45° 與軸加 45° 在盤上是同一族", () => {
    const plus = classifyContact(50, 50 + INDIRECT_OFFSET, ORB);
    const minus = classifyContact(50, 50 - INDIRECT_OFFSET, ORB);
    expect(plus?.kind).toBe("indirect45");
    expect(minus?.kind).toBe("indirect45");
  });

  it("超出容許度就不算接觸", () => {
    expect(classifyContact(50, 51.2, ORB)).toBeNull();
    expect(classifyContact(50, 50 + INDIRECT_OFFSET - 1.2, ORB)).toBeNull();
  });

  it("硬相位的四個位置都算直接接觸", () => {
    for (const offset of [0, 90, 180, 270]) {
      expect(classifyContact(12.5, 12.5 + offset, ORB)?.kind).toBe("direct");
    }
  });
});

describe("軸接觸", () => {
  it("只列出落在軸上的點，差距小的排前面", () => {
    // 軸在盤上 10°：太陽 100 → 10、金星 10.1 → 10.1、月亮 190.4 → 10.4；
    // 火星 70 → 盤上 70，與軸差 −30°，既不在軸上也不在軸 ±45° 上
    const points = [at("sun", 100), at("moon", 190.4), at("mars", 70), at("venus", 10.1)];
    const hits = pointContacts(10, points, DEFAULT_AXIS_ORB);
    expect(hits.map((h) => h.point)).toEqual(["sun", "venus", "moon"]);
    expect(hits[0].offset).toBeCloseTo(0, 9);
    expect(hits[2].offset).toBeCloseTo(0.4, 9);
  });

  it("剛好在軸 +45° 上的點算間接接觸，不是漏掉", () => {
    const hits = pointContacts(10, [at("mars", 55)], DEFAULT_AXIS_ORB);
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe("indirect45");
    expect(hits[0].offset).toBeCloseTo(0, 9);
  });
});

describe("中點樹", () => {
  it("兩點的中點落在軸上就會被列出", () => {
    // 太陽 20、月亮 40 的中點是 30
    const points = [at("sun", 20), at("moon", 40), at("mars", 200)];
    const hits = midpointContacts(30, points, DEFAULT_AXIS_ORB);
    const pair = hits.find((h) => h.a === "sun" && h.b === "moon");
    expect(pair).toBeDefined();
    expect(pair!.kind).toBe("direct");
    expect(pair!.offset).toBeCloseTo(0, 9);
  });

  it("中點與它對面的中點在 90 度盤上是同一點", () => {
    const points = [at("sun", 20), at("moon", 40)];
    expect(dial90(30)).toBeCloseTo(dial90(210), 9);
    expect(midpointContacts(dial90(210), points, DEFAULT_AXIS_ORB)).toHaveLength(1);
  });
});

describe("行星公式", () => {
  it("A + B − C 落在軸上就會被列出", () => {
    // 太陽 100 + 月亮 50 − 火星 30 = 120，在盤上是 30
    const points = [at("sun", 100), at("moon", 50), at("mars", 30), at("venus", 275)];
    const hits = formulaContacts(30, points, DEFAULT_AXIS_ORB);
    const wanted = hits.find((h) => h.c === "mars" && (h.a === "sun" || h.b === "sun"));
    expect(wanted).toBeDefined();
    expect(wanted!.longitude).toBeCloseTo(120, 9);
    expect(wanted!.kind).toBe("direct");
  });

  it("公式裡的三個點互不相同", () => {
    const points = [at("sun", 100), at("moon", 50), at("mars", 30)];
    for (const h of formulaContacts(30, points, 2)) {
      expect(new Set([h.a, h.b, h.c]).size).toBe(3);
    }
  });
});
