// SPDX-License-Identifier: AGPL-3.0-only
// 恆星的測試：星表完整性、歲差換算（Regulus 在 2000 年約獅子 29°50′、每 72 年約 1°）、合相判定。
import { describe, expect, it } from "vitest";
import {
  FIXED_STARS,
  equatorialToEcliptic,
  meanObliquity,
  starConjunctions,
  starPosition,
  starPositions,
} from "./fixedStars";

const J2000 = 2451545.0;
const JULIAN_YEAR = 365.25;
const star = (id: string) => {
  const found = FIXED_STARS.find((s) => s.id === id);
  if (!found) throw new Error(`星表裡沒有 ${id}`);
  return found;
};

describe("星表", () => {
  it("至少 30 顆，id 不重複", () => {
    expect(FIXED_STARS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(FIXED_STARS.map((s) => s.id)).size).toBe(FIXED_STARS.length);
  });

  it("赤經赤緯都在合理範圍內", () => {
    for (const s of FIXED_STARS) {
      expect(s.ra, s.id).toBeGreaterThanOrEqual(0);
      expect(s.ra, s.id).toBeLessThan(360);
      expect(s.dec, s.id).toBeGreaterThanOrEqual(-90);
      expect(s.dec, s.id).toBeLessThanOrEqual(90);
      expect(Number.isFinite(s.magnitude), s.id).toBe(true);
    }
  });

  it("收錄了常用的那幾顆", () => {
    for (const id of ["aldebaran", "regulus", "antares", "spica", "algol", "sirius", "fomalhaut", "vega"]) {
      expect(FIXED_STARS.map((s) => s.id)).toContain(id);
    }
  });
});

describe("座標換算", () => {
  it("J2000 的平黃赤交角約 23°26′21″", () => {
    expect(meanObliquity(J2000)).toBeCloseTo(23.4392911, 5);
    // 每世紀減少約 46.8 角秒
    expect((meanObliquity(J2000) - meanObliquity(J2000 + 36525)) * 3600).toBeCloseTo(46.815, 2);
  });

  it("赤道座標轉黃道座標：春分點與夏至點", () => {
    const vernal = equatorialToEcliptic(0, 0, 23.4392911);
    expect(vernal.longitude).toBeCloseTo(0, 9);
    expect(vernal.latitude).toBeCloseTo(0, 9);
    const summer = equatorialToEcliptic(90, 23.4392911, 23.4392911);
    expect(summer.longitude).toBeCloseTo(90, 6);
    expect(summer.latitude).toBeCloseTo(0, 6);
  });
});

describe("恆星位置", () => {
  it("Regulus 在 2000 年約在獅子座 29°50′", () => {
    const p = starPosition(star("regulus"), J2000);
    expect(p.sign).toBe(4); // 獅子座
    expect(p.degree).toBeCloseTo(29.83, 1); // 29°50′ ± 數角分
    expect(p.longitude).toBeCloseTo(149.83, 1);
  });

  it("其他幾顆在 2000 年的位置也對得上公開資料", () => {
    const expected: Record<string, number> = {
      aldebaran: 69.78, // 雙子 9°47′
      antares: 249.77, // 射手 9°46′
      spica: 203.83, // 天秤 23°50′
      algol: 56.17, // 金牛 26°10′
      sirius: 104.08, // 巨蟹 14°05′
      fomalhaut: 333.87, // 雙魚 3°52′
    };
    for (const [id, longitude] of Object.entries(expected)) {
      const p = starPosition(star(id), J2000);
      // 容許 3 角分：資料表存的是赤道座標，公開的黃經表本身也只標到角分
      expect(Math.abs(p.longitude - longitude), id).toBeLessThan(0.05);
    }
  });

  it("每 72 年黃經前進約 1 度（歲差）", () => {
    const s = star("regulus");
    const now = starPosition(s, J2000, { properMotion: false });
    const later = starPosition(s, J2000 + 72 * JULIAN_YEAR, { properMotion: false });
    const shift = later.longitude - now.longitude;
    expect(shift).toBeGreaterThan(0.99);
    expect(shift).toBeLessThan(1.02);
  });

  it("歲差大致是每年 50.3 角秒，兩百年內都成立", () => {
    const s = star("aldebaran");
    for (const years of [25, 50, 100, 200]) {
      const a = starPosition(s, J2000, { properMotion: false });
      const b = starPosition(s, J2000 + years * JULIAN_YEAR, { properMotion: false });
      const perYear = ((b.longitude - a.longitude) * 3600) / years;
      expect(perYear, `${years} 年`).toBeGreaterThan(49.5);
      expect(perYear, `${years} 年`).toBeLessThan(51.5);
    }
  });

  it("自行只造成很小的差別（Regulus 二十幾年不到 1 角分）", () => {
    const s = star("regulus");
    const jd = J2000 + 26 * JULIAN_YEAR;
    const withPm = starPosition(s, jd);
    const withoutPm = starPosition(s, jd, { properMotion: false });
    const diffArcmin = Math.abs(withPm.longitude - withoutPm.longitude) * 60;
    expect(diffArcmin).toBeLessThan(1);
    expect(diffArcmin).toBeGreaterThan(0);
  });

  it("自行大的恆星，天球上的位移量與自行的大小相符", () => {
    // 大角星的自行是 μα·cos δ = −1093、μδ = −1999 毫角秒／年，
    // 兩百年在天球上合計 sqrt(1093² + 1999²) × 200 毫角秒 ≈ 0.1266 度。
    // 它的自行幾乎是往南，所以大部分落在黃緯上，黃經只動幾十角秒。
    const s = star("arcturus");
    const jd = J2000 + 200 * JULIAN_YEAR;
    const withPm = starPosition(s, jd);
    const withoutPm = starPosition(s, jd, { properMotion: false });
    const dLat = withPm.latitude - withoutPm.latitude;
    const dLon = (withPm.longitude - withoutPm.longitude) * Math.cos((withPm.latitude * Math.PI) / 180);
    const expected = (Math.hypot(1093.4, 1999.4) * 200) / 3_600_000;
    expect(Math.hypot(dLon, dLat)).toBeCloseTo(expected, 3);
    expect(Math.abs(dLat)).toBeGreaterThan(Math.abs(dLon));
  });

  it("可以指定黃赤交角，差別很小但看得出來", () => {
    const s = star("algol");
    const base = starPosition(s, J2000);
    const tilted = starPosition(s, J2000, { obliquity: meanObliquity(J2000) + 0.01 });
    expect(tilted.longitude).not.toBe(base.longitude);
    expect(Math.abs(tilted.longitude - base.longitude)).toBeLessThan(0.02);
  });

  it("整張表依黃經排序", () => {
    const list = starPositions(J2000);
    expect(list).toHaveLength(FIXED_STARS.length);
    for (let i = 1; i < list.length; i += 1) {
      expect(list[i].longitude).toBeGreaterThanOrEqual(list[i - 1].longitude);
    }
  });
});

describe("恆星合相", () => {
  it("容許度內的才算，差距小的排前面", () => {
    const positions = starPositions(J2000);
    const regulus = positions.find((p) => p.star.id === "regulus");
    if (!regulus) throw new Error("找不到 Regulus");
    const points = [
      { id: "sun" as const, longitude: regulus.longitude + 0.4 },
      { id: "moon" as const, longitude: regulus.longitude + 0.9 },
      { id: "mars" as const, longitude: regulus.longitude + 2.5 },
    ];
    const hits = starConjunctions(positions, points, 1).filter((h) => h.star.id === "regulus");
    expect(hits.map((h) => h.point)).toEqual(["sun", "moon"]);
    expect(hits[0].orb).toBeCloseTo(0.4, 6);
  });

  it("容許度可以調，0 度時只有完全重合才算", () => {
    const positions = starPositions(J2000);
    const spica = positions.find((p) => p.star.id === "spica");
    if (!spica) throw new Error("找不到 Spica");
    const points = [{ id: "venus" as const, longitude: spica.longitude }];
    expect(starConjunctions(positions, points, 0).some((h) => h.star.id === "spica")).toBe(true);
    const off = [{ id: "venus" as const, longitude: spica.longitude + 0.5 }];
    expect(starConjunctions(positions, off, 0.2).some((h) => h.star.id === "spica")).toBe(false);
  });

  it("跨越 0 度也算得出來", () => {
    const positions = starPositions(J2000);
    const scheat = positions.find((p) => p.star.id === "scheat");
    if (!scheat) throw new Error("找不到 Scheat");
    expect(scheat.sign).toBe(11); // 雙魚座末端
    const points = [{ id: "sun" as const, longitude: 0.3 }];
    const hits = starConjunctions(positions, points, 1.5);
    expect(hits.some((h) => h.star.id === "scheat")).toBe(true);
  });
});
