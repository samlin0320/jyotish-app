// SPDX-License-Identifier: AGPL-3.0-only
// 分盤替代算法的測試：只用自己造的黃經，測不變量與依規則手算的例子。
import { describe, expect, it } from "vitest";
import { VARGA_NUMBERS, vargaPosition, type VargaNumber } from "./varga";
import {
  DEFAULT_VARGA_METHOD,
  NADIAMSA_BOUNDARIES,
  VARGA_METHODS,
  isVargaMethod,
  nadiamsaIndex,
  vargaMethodsOf,
  vargaPositionWith,
} from "./vargaMethods";

/** 星座序號加度數 → 黃經 */
const at = (rashi: number, degree: number) => rashi * 30 + degree;
const rashiWith = (lon: number, n: VargaNumber, id: string) => vargaPositionWith(lon, n, id).rashi;

const ARIES = 0, TAURUS = 1, GEMINI = 2, CANCER = 3, LEO = 4, VIRGO = 5, LIBRA = 6, SCORPIO = 7;
const SAGITTARIUS = 8, CAPRICORN = 9, AQUARIUS = 10, PISCES = 11;

/** 有替代算法的分盤 */
const WITH_METHODS = VARGA_NUMBERS.filter((n) => vargaMethodsOf(n).length > 0);

describe("分盤算法清單", () => {
  it("每張分盤的第一個算法是預設，代號不重複，名稱與說明不是空的", () => {
    expect(WITH_METHODS.length).toBeGreaterThan(0);
    for (const n of WITH_METHODS) {
      const methods = vargaMethodsOf(n);
      expect(methods[0].id).toBe(DEFAULT_VARGA_METHOD);
      expect(methods.length).toBeGreaterThanOrEqual(2);
      expect(new Set(methods.map((m) => m.id)).size).toBe(methods.length);
      for (const m of methods) {
        expect(m.label.length).toBeGreaterThan(0);
        expect(m.note.length).toBeGreaterThan(0);
        expect(isVargaMethod(n, m.id)).toBe(true);
      }
    }
  });

  it("沒有替代算法的分盤回傳空陣列", () => {
    for (const n of [1, 6, 40, 45, 144] as VargaNumber[]) {
      expect(vargaMethodsOf(n)).toEqual([]);
      expect(VARGA_METHODS[n]).toBeUndefined();
    }
  });

  it("不認得的代號不算合法算法", () => {
    expect(isVargaMethod(7, "沒有這個算法")).toBe(false);
    expect(isVargaMethod(1, DEFAULT_VARGA_METHOD)).toBe(true);
  });
});

describe("vargaPositionWith 的不變量", () => {
  it("預設算法、省略代號、不認得的代號都與 vargaPosition() 完全相同", () => {
    for (const n of VARGA_NUMBERS) {
      for (let lon = 0; lon < 360; lon += 0.713) {
        const expected = vargaPosition(lon, n);
        expect(vargaPositionWith(lon, n, DEFAULT_VARGA_METHOD)).toEqual(expected);
        expect(vargaPositionWith(lon, n)).toEqual(expected);
        expect(vargaPositionWith(lon, n, null)).toEqual(expected);
        expect(vargaPositionWith(lon, n, "沒有這個算法")).toEqual(expected);
      }
    }
  });

  it("每種算法對 0–360° 都回傳 0–11 的星座與 0–30° 的度數，分盤黃經與兩者一致", () => {
    const bad: string[] = [];
    for (const n of WITH_METHODS) {
      for (const m of vargaMethodsOf(n)) {
        for (let lon = 0; lon < 360; lon += 0.0371) {
          const p = vargaPositionWith(lon, n, m.id);
          const ok =
            Number.isInteger(p.rashi) &&
            p.rashi >= 0 &&
            p.rashi <= 11 &&
            p.degree >= 0 &&
            p.degree <= 30 &&
            Math.abs(p.longitude - (p.rashi * 30 + p.degree)) < 1e-9;
          if (!ok) bad.push(`D${n} ${m.id} @ ${lon}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("負的或超過 360° 的黃經會先折回 0–360°", () => {
    for (const n of WITH_METHODS) {
      for (const m of vargaMethodsOf(n)) {
        const a = vargaPositionWith(47.3, n, m.id);
        expect(vargaPositionWith(47.3 + 360, n, m.id).rashi).toBe(a.rashi);
        expect(vargaPositionWith(47.3 - 720, n, m.id).rashi).toBe(a.rashi);
      }
    }
  });
});

describe("等分的算法：每個星座分成 n 等份", () => {
  it("每一份的中點度數是 15°，同一份裡的兩個點落在同一個星座", () => {
    const bad: string[] = [];
    for (const n of WITH_METHODS) {
      if (n === 150) continue; // D150 另有不等分的算法，另外測
      for (const m of vargaMethodsOf(n)) {
        const size = 30 / n;
        for (let rashi = 0; rashi < 12; rashi++) {
          for (let part = 0; part < n; part++) {
            const mid = vargaPositionWith(at(rashi, (part + 0.5) * size), n, m.id);
            const near = vargaPositionWith(at(rashi, (part + 0.9) * size), n, m.id);
            if (Math.abs(mid.degree - 15) > 1e-6 || Math.abs(near.degree - 27) > 1e-6 || mid.rashi !== near.rashi) {
              bad.push(`D${n} ${m.id} 星座 ${rashi} 第 ${part} 分`);
            }
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("Parivritti（循環排列）", () => {
  it("D3、D4、D5、D10：從牡羊 0° 起每一分依序對應牡羊、金牛…", () => {
    for (const n of [3, 4, 5, 10] as VargaNumber[]) {
      const size = 30 / n;
      for (let index = 0; index < 12 * n; index++) {
        expect(rashiWith((index + 0.5) * size, n, "parivritti")).toBe(index % 12);
      }
    }
  });

  it("手算：D3 金牛 5° 是第四分 → 巨蟹；D5 雙子 29° 是第十五分 → 雙子；D10 金牛 1° 是第十一分 → 水瓶", () => {
    expect(rashiWith(at(TAURUS, 5), 3, "parivritti")).toBe(CANCER);
    expect(rashiWith(at(GEMINI, 29), 5, "parivritti")).toBe(GEMINI);
    expect(rashiWith(at(TAURUS, 1), 10, "parivritti")).toBe(AQUARIUS);
    expect(rashiWith(at(CANCER, 29), 4, "parivritti")).toBe(CANCER);
  });
});

describe("D3 Drekkana", () => {
  it("Somanatha：奇數星座從牡羊順數，偶數星座從雙魚逆數", () => {
    const rows: [number, number[]][] = [
      [ARIES, [ARIES, TAURUS, GEMINI]],
      [GEMINI, [CANCER, LEO, VIRGO]],
      [LEO, [LIBRA, SCORPIO, SAGITTARIUS]],
      [LIBRA, [CAPRICORN, AQUARIUS, PISCES]],
      [SAGITTARIUS, [ARIES, TAURUS, GEMINI]],
      [TAURUS, [PISCES, AQUARIUS, CAPRICORN]],
      [CANCER, [SAGITTARIUS, SCORPIO, LIBRA]],
      [VIRGO, [VIRGO, LEO, CANCER]],
      [SCORPIO, [GEMINI, TAURUS, ARIES]],
      [PISCES, [SAGITTARIUS, SCORPIO, LIBRA]],
    ];
    for (const [rashi, expected] of rows) {
      expect([5, 15, 25].map((d) => rashiWith(at(rashi, d), 3, "somanatha"))).toEqual(expected);
    }
  });

  it("Jagannatha：啟動星座 1-5-9、固定星座 9-1-5、變動星座 5-9-1", () => {
    const rows: [number, number[]][] = [
      [ARIES, [ARIES, LEO, SAGITTARIUS]],
      [TAURUS, [CAPRICORN, TAURUS, VIRGO]],
      [GEMINI, [LIBRA, AQUARIUS, GEMINI]],
      [CANCER, [CANCER, SCORPIO, PISCES]],
      [LEO, [ARIES, LEO, SAGITTARIUS]],
      [PISCES, [CANCER, SCORPIO, PISCES]],
    ];
    for (const [rashi, expected] of rows) {
      expect([5, 15, 25].map((d) => rashiWith(at(rashi, d), 3, "jagannatha"))).toEqual(expected);
    }
  });
});

describe("偶數星座逆數的算法", () => {
  it("D7 even 7th→1st reverse：金牛從天蠍逆數到金牛，奇數星座不變", () => {
    expect(rashiWith(at(TAURUS, 1), 7, "even-7-to-1-reverse")).toBe(SCORPIO);
    expect(rashiWith(at(TAURUS, 6), 7, "even-7-to-1-reverse")).toBe(LIBRA);
    expect(rashiWith(at(TAURUS, 29), 7, "even-7-to-1-reverse")).toBe(TAURUS);
    expect(rashiWith(at(ARIES, 29), 7, "even-7-to-1-reverse")).toBe(LIBRA);
  });

  it("D7 even 1st→7th reverse：金牛從金牛逆數到天蠍", () => {
    expect(rashiWith(at(TAURUS, 1), 7, "even-1-to-7-reverse")).toBe(TAURUS);
    expect(rashiWith(at(TAURUS, 6), 7, "even-1-to-7-reverse")).toBe(ARIES);
    expect(rashiWith(at(TAURUS, 29), 7, "even-1-to-7-reverse")).toBe(SCORPIO);
    expect(rashiWith(at(GEMINI, 1), 7, "even-1-to-7-reverse")).toBe(GEMINI);
  });

  it("D10 的三種：金牛分別從第九、第六、第五座逆數", () => {
    expect(rashiWith(at(TAURUS, 1), 10, "even-9-to-12-reverse")).toBe(CAPRICORN);
    expect(rashiWith(at(TAURUS, 29), 10, "even-9-to-12-reverse")).toBe(ARIES);
    expect(rashiWith(at(TAURUS, 1), 10, "even-6-to-9-reverse")).toBe(LIBRA);
    expect(rashiWith(at(TAURUS, 29), 10, "even-6-to-9-reverse")).toBe(CAPRICORN);
    expect(rashiWith(at(TAURUS, 1), 10, "even-5-to-8-reverse")).toBe(VIRGO);
    expect(rashiWith(at(TAURUS, 29), 10, "even-5-to-8-reverse")).toBe(SAGITTARIUS);
    for (const id of ["even-9-to-12-reverse", "even-6-to-9-reverse", "even-5-to-8-reverse"]) {
      expect(rashiWith(at(ARIES, 4), 10, id)).toBe(TAURUS);
    }
  });

  it("D24 even sign reversal：偶數星座從巨蟹逆數，最後一分是獅子", () => {
    expect(rashiWith(at(TAURUS, 0.5), 24, "even-reversal")).toBe(CANCER);
    expect(rashiWith(at(TAURUS, 2), 24, "even-reversal")).toBe(GEMINI);
    expect(rashiWith(at(TAURUS, 29.5), 24, "even-reversal")).toBe(LEO);
    expect(rashiWith(at(ARIES, 2), 24, "even-reversal")).toBe(VIRGO);
  });
});

describe("偶數星座從尾端數起的算法", () => {
  it("奇數星座與預設相同；偶數星座的第 k 分等於預設的倒數第 k 分", () => {
    for (const n of [12, 16, 20, 27] as VargaNumber[]) {
      const size = 30 / n;
      for (let rashi = 0; rashi < 12; rashi++) {
        for (let part = 0; part < n; part++) {
          const got = rashiWith(at(rashi, (part + 0.5) * size), n, "even-reversal");
          const mirror = rashi % 2 === 0 ? part : n - 1 - part;
          expect(got).toBe(vargaPosition(at(rashi, (mirror + 0.5) * size), n).rashi);
        }
      }
    }
  });

  it("手算：D12 金牛第一分是牡羊、最後一分是金牛；D16 金牛第一分是天蠍；D27 金牛第一分是處女", () => {
    expect(rashiWith(at(TAURUS, 1), 12, "even-reversal")).toBe(ARIES);
    expect(rashiWith(at(TAURUS, 29), 12, "even-reversal")).toBe(TAURUS);
    expect(rashiWith(at(TAURUS, 0.5), 16, "even-reversal")).toBe(SCORPIO);
    expect(rashiWith(at(TAURUS, 29.5), 16, "even-reversal")).toBe(LEO);
    expect(rashiWith(at(TAURUS, 0.5), 20, "even-reversal")).toBe(CANCER);
    expect(rashiWith(at(TAURUS, 0.5), 27, "even-reversal")).toBe(VIRGO);
    expect(rashiWith(at(TAURUS, 29.9), 27, "even-reversal")).toBe(CANCER);
  });
});

describe("其他單一算法", () => {
  it("D8 Tattva：啟動從牡羊、固定從獅子、變動從射手起", () => {
    expect(rashiWith(at(ARIES, 1), 8, "tattva")).toBe(ARIES);
    expect(rashiWith(at(TAURUS, 1), 8, "tattva")).toBe(LEO);
    expect(rashiWith(at(GEMINI, 1), 8, "tattva")).toBe(SAGITTARIUS);
    expect(rashiWith(at(TAURUS, 29), 8, "tattva")).toBe(PISCES);
    expect(rashiWith(at(CANCER, 5), 8, "tattva")).toBe(TAURUS);
  });

  it("D11 Raman：從第十二座逆數十一個星座", () => {
    expect(rashiWith(at(ARIES, 1), 11, "raman")).toBe(PISCES);
    expect(rashiWith(at(ARIES, 29), 11, "raman")).toBe(TAURUS);
    expect(rashiWith(at(TAURUS, 1), 11, "raman")).toBe(ARIES);
    expect(rashiWith(at(TAURUS, 29), 11, "raman")).toBe(GEMINI);
    // 與預設（從牡羊起連續順數）互為鏡像：兩者的星座序號相加是 11
    for (let lon = 0.01; lon < 360; lon += 0.53) {
      expect(rashiWith(lon, 11, "raman") + vargaPosition(lon, 11).rashi).toBe(11);
    }
  });
});

describe("D9 Navamsa", () => {
  it("Kalachakra：第一組月宿（牡羊 0° 到金牛 10°）照一般順序，第二組依 Apasavya 順序", () => {
    const pada = 30 / 9;
    // 牡羊 0° 起的 12 個 pada：牡羊…雙魚
    for (let i = 0; i < 12; i++) expect(rashiWith((i + 0.5) * pada, 9, "kalachakra")).toBe(i);
    // 第 13 到 24 個 pada（Rohini、Mrigashira、Ardra）
    const apasavya = [SCORPIO, LIBRA, VIRGO, CANCER, LEO, GEMINI, TAURUS, ARIES, PISCES, AQUARIUS, CAPRICORN, SAGITTARIUS];
    for (let i = 0; i < 12; i++) expect(rashiWith((12 + i + 0.5) * pada, 9, "kalachakra")).toBe(apasavya[i]);
    // 第三組（Punarvasu 起）回到一般順序
    expect(rashiWith((24 + 0.5) * pada, 9, "kalachakra")).toBe(ARIES);
    // 最後一組（Purva Bhadrapada 第一個 pada 起）也是一般順序，最後一個 pada 是雙魚
    expect(rashiWith(359.9, 9, "kalachakra")).toBe(PISCES);
  });

  it("Kalachakra：單數組與一般 Navamsa 相同", () => {
    for (let lon = 0.01; lon < 40; lon += 0.37) {
      expect(rashiWith(lon, 9, "kalachakra")).toBe(vargaPosition(lon, 9).rashi);
    }
  });

  it("Krishna Mishra：偶數星座從一般 Navamsa 的起點逆數", () => {
    // 金牛（土象，起點摩羯）：摩羯、射手、天蠍…
    expect(rashiWith(at(TAURUS, 1), 9, "krishna-mishra")).toBe(CAPRICORN);
    expect(rashiWith(at(TAURUS, 5), 9, "krishna-mishra")).toBe(SAGITTARIUS);
    expect(rashiWith(at(TAURUS, 29), 9, "krishna-mishra")).toBe(TAURUS);
    // 巨蟹（水象，起點巨蟹）：巨蟹、雙子…
    expect(rashiWith(at(CANCER, 1), 9, "krishna-mishra")).toBe(CANCER);
    expect(rashiWith(at(CANCER, 29), 9, "krishna-mishra")).toBe(SCORPIO);
    // 奇數星座不變
    expect(rashiWith(at(LEO, 12), 9, "krishna-mishra")).toBe(vargaPosition(at(LEO, 12), 9).rashi);
  });

  it("Krishna Mishra：各星座出現的次數不平均（12、9、6 次三種）", () => {
    const count = new Array<number>(12).fill(0);
    for (let i = 0; i < 108; i++) count[rashiWith((i + 0.5) * (30 / 9), 9, "krishna-mishra")]++;
    expect([...new Set(count)].sort((a, b) => a - b)).toEqual([6, 9, 12]);
    expect(count.reduce((a, b) => a + b, 0)).toBe(108);
  });
});

describe("D30、D60、D81、D108", () => {
  it("D30 Parivritti Trimsa：每 1° 一分，從牡羊 0° 起循環", () => {
    expect(rashiWith(at(ARIES, 0.5), 30, "parivritti")).toBe(ARIES);
    expect(rashiWith(at(ARIES, 13.5), 30, "parivritti")).toBe(TAURUS);
    // 金牛 0°–1° 是第 31 分 → 31 除以 12 餘 7 → 天秤
    expect(rashiWith(at(TAURUS, 0.5), 30, "parivritti")).toBe(LIBRA);
    expect(vargaPositionWith(at(TAURUS, 0.5), 30, "parivritti").degree).toBeCloseTo(15, 9);
  });

  it("D30 Shashtyamsa-like：每 1° 一分，從本座起", () => {
    expect(rashiWith(at(CANCER, 0.5), 30, "shashtyamsa-like")).toBe(CANCER);
    expect(rashiWith(at(CANCER, 1.5), 30, "shashtyamsa-like")).toBe(LEO);
    expect(rashiWith(at(CANCER, 12.25), 30, "shashtyamsa-like")).toBe(CANCER);
    expect(vargaPositionWith(at(CANCER, 12.25), 30, "shashtyamsa-like").degree).toBeCloseTo(7.5, 9);
  });

  it("D60 從牡羊起算：每個星座都從牡羊起", () => {
    expect(rashiWith(at(CANCER, 0.2), 60, "from-aries")).toBe(ARIES);
    expect(rashiWith(at(CANCER, 0.7), 60, "from-aries")).toBe(TAURUS);
    expect(rashiWith(at(SCORPIO, 6.2), 60, "from-aries")).toBe(ARIES);
  });

  it("D60 偶數星座反向：偶數星座從尾端數起", () => {
    // 金牛第一分：從本座起算是第 60 分的星座（金牛 + 59 → 牡羊），之後逆數
    expect(rashiWith(at(TAURUS, 0.2), 60, "even-reversal")).toBe(ARIES);
    expect(rashiWith(at(TAURUS, 0.7), 60, "even-reversal")).toBe(PISCES);
    expect(rashiWith(at(TAURUS, 29.8), 60, "even-reversal")).toBe(TAURUS);
    expect(rashiWith(at(ARIES, 0.7), 60, "even-reversal")).toBe(TAURUS);
    // 從牡羊起算：偶數星座第一分是雙魚，之後逆數，最後一分是牡羊
    expect(rashiWith(at(TAURUS, 0.2), 60, "from-aries-even-reversal")).toBe(PISCES);
    expect(rashiWith(at(TAURUS, 0.7), 60, "from-aries-even-reversal")).toBe(AQUARIUS);
    expect(rashiWith(at(TAURUS, 29.8), 60, "from-aries-even-reversal")).toBe(ARIES);
    expect(rashiWith(at(GEMINI, 0.7), 60, "from-aries-even-reversal")).toBe(TAURUS);
  });

  it("D81 Kalachakra：兩層都用 Kalachakra Navamsa", () => {
    for (let lon = 0.013; lon < 360; lon += 0.917) {
      const first = vargaPositionWith(lon, 9, "kalachakra");
      expect(rashiWith(lon, 81, "kalachakra")).toBe(rashiWith(first.longitude, 9, "kalachakra"));
    }
    // 牡羊最前面的 pada 兩層都是一般順序：牡羊 0°–0°22′13″ 還在牡羊
    expect(rashiWith(0.1, 81, "kalachakra")).toBe(ARIES);
    expect(rashiWith(0.5, 81, "kalachakra")).toBe(TAURUS);
  });

  it("D108 Rasi / 108：每 16′40″ 一分，都從牡羊起", () => {
    const size = 30 / 108;
    expect(rashiWith(at(LEO, 0.5 * size), 108, "rasi-108")).toBe(ARIES);
    expect(rashiWith(at(LEO, 13.5 * size), 108, "rasi-108")).toBe(TAURUS);
    expect(rashiWith(at(LEO, 107.5 * size), 108, "rasi-108")).toBe(PISCES);
  });
});

describe("D2 Hora", () => {
  /** 一個星座前半（7°）與後半（22°）落在哪兩個星座 */
  const halves = (rashi: number, id: string) => [rashiWith(at(rashi, 7), 2, id), rashiWith(at(rashi, 22), 2, id)];

  it("Parivritti Dwaya：牡羊是牡羊、金牛；金牛是雙子、巨蟹；雙魚是水瓶、雙魚", () => {
    expect(halves(ARIES, "parivritti")).toEqual([ARIES, TAURUS]);
    expect(halves(TAURUS, "parivritti")).toEqual([GEMINI, CANCER]);
    expect(halves(PISCES, "parivritti")).toEqual([AQUARIUS, PISCES]);
  });

  it("Uma/Shambhu：循環排列，偶數星座的兩個 Hora 對調", () => {
    expect(halves(ARIES, "uma-shambhu")).toEqual([ARIES, TAURUS]);
    expect(halves(TAURUS, "uma-shambhu")).toEqual([CANCER, GEMINI]);
    expect(halves(GEMINI, "uma-shambhu")).toEqual([LEO, VIRGO]);
    expect(halves(CANCER, "uma-shambhu")).toEqual([SCORPIO, LIBRA]);
  });

  it("Samasaptaka、Mandooka、Labha Mandooka：前半本座，後半第七、第三、第十一座", () => {
    for (let rashi = 0; rashi < 12; rashi++) {
      expect(halves(rashi, "samasaptaka")).toEqual([rashi, (rashi + 6) % 12]);
      expect(halves(rashi, "mandooka")).toEqual([rashi, (rashi + 2) % 12]);
      expect(halves(rashi, "labha-mandooka")).toEqual([rashi, (rashi + 10) % 12]);
    }
  });

  it("Kashinatha：太陽的 Hora 落在座主的晝座，月亮的 Hora 落在夜座", () => {
    expect(halves(ARIES, "kashinatha")).toEqual([SCORPIO, ARIES]); // 火星：晝天蠍、夜牡羊
    expect(halves(TAURUS, "kashinatha")).toEqual([TAURUS, LIBRA]); // 偶數星座前半是月亮的 Hora
    expect(halves(CANCER, "kashinatha")).toEqual([CANCER, LEO]);
    expect(halves(LEO, "kashinatha")).toEqual([LEO, CANCER]);
    expect(halves(SAGITTARIUS, "kashinatha")).toEqual([PISCES, SAGITTARIUS]);
    expect(halves(AQUARIUS, "kashinatha")).toEqual([AQUARIUS, CAPRICORN]);
  });

  it("Jagannatha：太陽的 Hora 落在本座／第七座裡位於獅子到摩羯的那個", () => {
    expect(halves(ARIES, "jagannatha")).toEqual([LIBRA, ARIES]);
    expect(halves(TAURUS, "jagannatha")).toEqual([TAURUS, SCORPIO]);
    expect(halves(LEO, "jagannatha")).toEqual([LEO, AQUARIUS]);
    expect(halves(CAPRICORN, "jagannatha")).toEqual([CANCER, CAPRICORN]);
    // 每個星座的兩個 Hora 一定是本座與第七座各一個
    for (let rashi = 0; rashi < 12; rashi++) {
      expect(halves(rashi, "jagannatha").sort((a, b) => a - b)).toEqual([rashi, (rashi + 6) % 12].sort((a, b) => a - b));
    }
  });

  it("Raman：前半本座座主、後半第十一座座主，依太陽／月亮的 Hora 取晝座／夜座", () => {
    // 牡羊：前半火星、太陽的 Hora → 天蠍；後半第十一座水瓶的座主土星、月亮的 Hora → 摩羯
    expect(halves(ARIES, "raman")).toEqual([SCORPIO, CAPRICORN]);
    // 金牛：前半金星、月亮的 Hora → 金牛；後半第十一座雙魚的座主木星、太陽的 Hora → 雙魚
    expect(halves(TAURUS, "raman")).toEqual([TAURUS, PISCES]);
    // 巨蟹：前半座主是月亮 → 巨蟹本身；後半第十一座金牛的座主金星、太陽的 Hora → 天秤
    expect(halves(CANCER, "raman")).toEqual([CANCER, LIBRA]);
  });

  it("Raman-SJC Hybrid：只有座主是日月、且 Hora 與它相反時和 Raman 不同", () => {
    // 處女後半：第十一座是巨蟹（月亮），這一半是太陽的 Hora → Raman 留在巨蟹，SJC 落在獅子
    expect(halves(VIRGO, "raman")).toEqual([GEMINI, CANCER]);
    expect(halves(VIRGO, "raman-sjc")).toEqual([GEMINI, LEO]);
    // 天秤後半：第十一座是獅子（太陽），這一半是月亮的 Hora → Raman 留在獅子，SJC 落在巨蟹
    expect(halves(LIBRA, "raman")).toEqual([LIBRA, LEO]);
    expect(halves(LIBRA, "raman-sjc")).toEqual([LIBRA, CANCER]);
    for (let rashi = 0; rashi < 12; rashi++) {
      if (rashi === VIRGO || rashi === LIBRA) continue;
      expect(halves(rashi, "raman-sjc")).toEqual(halves(rashi, "raman"));
    }
  });

  it("Niranjan：奇數星座取第三、第八座座主，偶數星座取第二、第七座座主", () => {
    // 牡羊：前半第三座雙子的座主水星、太陽的 Hora → 處女；後半第八座天蠍的座主火星、月亮的 Hora → 牡羊
    expect(halves(ARIES, "niranjan")).toEqual([VIRGO, ARIES]);
    // 金牛：前半第二座雙子的座主水星、月亮的 Hora → 雙子；後半第七座天蠍的座主火星、太陽的 Hora → 天蠍
    expect(halves(TAURUS, "niranjan")).toEqual([GEMINI, SCORPIO]);
    // 雙子：前半第三座獅子（太陽）→ 獅子本身；後半第八座摩羯的座主土星、月亮的 Hora → 摩羯
    expect(halves(GEMINI, "niranjan")).toEqual([LEO, CAPRICORN]);
    // 射手：前半第三座水瓶的座主土星、太陽的 Hora → 水瓶；後半第八座巨蟹（月亮）→ 巨蟹本身
    expect(halves(SAGITTARIUS, "niranjan")).toEqual([AQUARIUS, CANCER]);
  });

  it("Niranjan-SJC Hybrid：只有座主是日月、且 Hora 與它相反時和 Niranjan 不同", () => {
    // 巨蟹前半：第二座是獅子（太陽），這一半是月亮的 Hora → Niranjan 留在獅子，SJC 落在巨蟹
    expect(halves(CANCER, "niranjan")).toEqual([LEO, AQUARIUS]);
    expect(halves(CANCER, "niranjan-sjc")).toEqual([CANCER, AQUARIUS]);
    // 摩羯後半：第七座是巨蟹（月亮），這一半是太陽的 Hora → Niranjan 留在巨蟹，SJC 落在獅子
    expect(halves(CAPRICORN, "niranjan")).toEqual([CAPRICORN, CANCER]);
    expect(halves(CAPRICORN, "niranjan-sjc")).toEqual([CAPRICORN, LEO]);
    for (let rashi = 0; rashi < 12; rashi++) {
      if (rashi === CANCER || rashi === CAPRICORN) continue;
      expect(halves(rashi, "niranjan-sjc")).toEqual(halves(rashi, "niranjan"));
    }
  });

  it("度數與預設算法相同", () => {
    for (const m of vargaMethodsOf(2)) {
      expect(vargaPositionWith(at(VIRGO, 20.8), 2, m.id).degree).toBeCloseTo(vargaPosition(at(VIRGO, 20.8), 2).degree, 9);
    }
  });
});

describe("D3 Uma/Shambhu 與 D24 double reversal", () => {
  it("D3 Uma/Shambhu：循環排列，偶數星座倒排", () => {
    const row = (rashi: number) => [5, 15, 25].map((d) => rashiWith(at(rashi, d), 3, "uma-shambhu"));
    expect(row(ARIES)).toEqual([ARIES, TAURUS, GEMINI]);
    expect(row(TAURUS)).toEqual([VIRGO, LEO, CANCER]);
    expect(row(GEMINI)).toEqual([LIBRA, SCORPIO, SAGITTARIUS]);
    expect(row(CANCER)).toEqual([PISCES, AQUARIUS, CAPRICORN]);
  });

  it("D24 double reversal：所有星座都從獅子順數，最後一分是巨蟹", () => {
    expect(rashiWith(at(TAURUS, 0.5), 24, "double-reversal")).toBe(LEO);
    expect(rashiWith(at(TAURUS, 29.5), 24, "double-reversal")).toBe(CANCER);
    for (let lon = 0.3; lon < 30; lon += 1.25) {
      expect(rashiWith(lon, 24, "double-reversal")).toBe(vargaPosition(lon, 24).rashi);
      // 偶數星座：與 even-reversal 的順序正好相反
      expect(rashiWith(30 + lon, 24, "double-reversal")).toBe(rashiWith(60 - lon, 24, "even-reversal"));
    }
  });
});

describe("D150 不等分（Chandra Kala Nadi）", () => {
  it("十六分盤的分界疊起來剛好 150 段，左右對稱，最寬 30′、最窄 1′40″", () => {
    expect(NADIAMSA_BOUNDARIES.length).toBe(150);
    expect(NADIAMSA_BOUNDARIES[0]).toBe(0);
    const widths = NADIAMSA_BOUNDARIES.map((b, i) => (NADIAMSA_BOUNDARIES[i + 1] ?? 30) - b);
    expect(Math.max(...widths)).toBeCloseTo(0.5, 9);
    expect(Math.min(...widths)).toBeCloseTo(1 / 36, 9);
    expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(30, 9);
    for (let i = 0; i < 150; i++) expect(widths[i]).toBeCloseTo(widths[149 - i], 9);
    // 幾個手算得出的分界：D60 的 30′、D45 的 40′、D40 的 45′、D30 的 1°
    expect(NADIAMSA_BOUNDARIES.slice(1, 5).map((b) => Math.round(b * 60))).toEqual([30, 40, 45, 60]);
  });

  it("序號：啟動星座順數、固定星座逆數、變動星座從第 76 段起", () => {
    expect(nadiamsaIndex(at(ARIES, 0.1))).toBe(0);
    expect(nadiamsaIndex(at(ARIES, 0.55))).toBe(1);
    expect(nadiamsaIndex(at(ARIES, 29.9))).toBe(149);
    expect(nadiamsaIndex(at(TAURUS, 0.1))).toBe(149);
    expect(nadiamsaIndex(at(TAURUS, 29.9))).toBe(0);
    expect(nadiamsaIndex(at(GEMINI, 0.1))).toBe(75);
    expect(nadiamsaIndex(at(GEMINI, 14.9))).toBe(149);
    expect(nadiamsaIndex(at(GEMINI, 15.1))).toBe(0);
    expect(nadiamsaIndex(at(GEMINI, 29.9))).toBe(74);
  });

  it("每個星座的 150 個序號各出現一次", () => {
    for (let rashi = 0; rashi < 3; rashi++) {
      const seen = new Set<number>();
      NADIAMSA_BOUNDARIES.forEach((b, i) => {
        const mid = (b + (NADIAMSA_BOUNDARIES[i + 1] ?? 30)) / 2;
        seen.add(nadiamsaIndex(at(rashi, mid)));
      });
      expect(seen.size).toBe(150);
    }
  });

  it("星座從本座起依序號順數；度數與等分的算法相同", () => {
    expect(rashiWith(at(ARIES, 0.1), 150, "unequal")).toBe(ARIES);
    expect(rashiWith(at(ARIES, 0.55), 150, "unequal")).toBe(TAURUS);
    // 金牛 0.1° 是第 150 段：金牛 + 149 → 天秤
    expect(rashiWith(at(TAURUS, 0.1), 150, "unequal")).toBe(LIBRA);
    // 雙子 0.1° 是第 76 段：雙子 + 75 → 處女；雙子 15.1° 是第 1 段 → 雙子
    expect(rashiWith(at(GEMINI, 0.1), 150, "unequal")).toBe(VIRGO);
    expect(rashiWith(at(GEMINI, 15.1), 150, "unequal")).toBe(GEMINI);
    for (let lon = 0.07; lon < 360; lon += 1.913) {
      expect(vargaPositionWith(lon, 150, "unequal").degree).toBeCloseTo(vargaPosition(lon, 150).degree, 9);
    }
  });
});
