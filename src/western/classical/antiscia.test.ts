// SPDX-License-Identifier: AGPL-3.0-only
// 映點與反映點的測試：對稱軸、互為映點的關係。
import { describe, expect, it } from "vitest";
import { norm360 } from "@/core/zodiac";
import type { PointId } from "@/western/types";
import { antiscion, antisciaRows, contraAntiscion, findAntiscia } from "./antiscia";

describe("映點", () => {
  it("以 0 度巨蟹—0 度摩羯軸對稱", () => {
    expect(antiscion(10)).toBeCloseTo(170, 10); // 牡羊 10° → 處女 20°
    expect(antiscion(80)).toBeCloseTo(100, 10); // 雙子 20° → 巨蟹 10°
    expect(antiscion(90)).toBeCloseTo(90, 10); // 0° 巨蟹是自己的映點
    expect(antiscion(270)).toBeCloseTo(270, 10); // 0° 摩羯也是
  });

  it("映點取兩次會回到原處", () => {
    for (let lon = 0; lon < 360; lon += 7) {
      expect(antiscion(antiscion(lon))).toBeCloseTo(lon, 9);
      expect(contraAntiscion(contraAntiscion(lon))).toBeCloseTo(lon, 9);
    }
  });

  it("一對映點離至點軸等距", () => {
    for (let lon = 0; lon < 360; lon += 11) {
      const mirrored = antiscion(lon);
      const toAxis = (x: number) => {
        const d = Math.abs(norm360(x - 90));
        return Math.min(d, 360 - d);
      };
      expect(toAxis(mirrored)).toBeCloseTo(toAxis(lon), 9);
    }
  });

  it("反映點以 0 度牡羊—0 度天秤軸對稱，與映點相差 180 度", () => {
    expect(contraAntiscion(10)).toBeCloseTo(350, 10); // 牡羊 10° → 雙魚 20°
    expect(contraAntiscion(0)).toBeCloseTo(0, 10);
    for (let lon = 3; lon < 360; lon += 13) {
      expect(norm360(contraAntiscion(lon) - antiscion(lon))).toBeCloseTo(180, 9);
    }
  });

  it("列出每顆星的映點與反映點位置", () => {
    const rows = antisciaRows([{ id: "sun", longitude: 10 }]);
    expect(rows[0].antiscion).toBeCloseTo(170, 10);
    expect(rows[0].antiscionSign).toBe(5); // 處女座
    expect(rows[0].antiscionDegree).toBeCloseTo(20, 10);
    expect(rows[0].contraSign).toBe(11); // 雙魚座
    expect(rows[0].contraDegree).toBeCloseTo(20, 10);
  });
});

describe("互成映點的星體對", () => {
  const points: { id: PointId; longitude: number }[] = [
    { id: "sun", longitude: 10 },
    { id: "moon", longitude: 170.5 },
    { id: "mars", longitude: 349.8 },
    { id: "saturn", longitude: 200 },
  ];

  it("找出互成映點與反映點的組合", () => {
    const pairs = findAntiscia(points, 1);
    const antiscia = pairs.filter((p) => p.kind === "antiscion");
    expect(antiscia).toHaveLength(1);
    expect([antiscia[0].a, antiscia[0].b]).toEqual(["sun", "moon"]);
    expect(antiscia[0].orb).toBeCloseTo(0.5, 6);

    const contra = pairs.filter((p) => p.kind === "contra");
    expect(contra).toHaveLength(1);
    expect([contra[0].a, contra[0].b]).toEqual(["sun", "mars"]);
    expect(contra[0].orb).toBeCloseTo(0.2, 6);
  });

  it("關係是互相的：換邊算差距一樣", () => {
    const forward = findAntiscia([points[0], points[1]], 1)[0];
    const backward = findAntiscia([points[1], points[0]], 1)[0];
    expect(backward.orb).toBeCloseTo(forward.orb, 9);
    expect([backward.a, backward.b]).toEqual(["moon", "sun"]);
  });

  it("容許度之外就不算", () => {
    expect(findAntiscia(points, 0.1)).toHaveLength(0);
    expect(findAntiscia(points, 1).length).toBeGreaterThan(0);
  });

  it("差距小的排前面", () => {
    const pairs = findAntiscia(points, 5);
    for (let i = 1; i < pairs.length; i += 1) {
      expect(pairs[i].orb).toBeGreaterThanOrEqual(pairs[i - 1].orb);
    }
  });
});
