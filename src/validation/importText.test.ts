// SPDX-License-Identifier: AGPL-3.0-only
// 文字匯入的測試。這裡的樣本是自己編的幾種常見版面，不是任何軟體的實際輸出；
// 數值取自本專案的基準盤（1990-06-01 06:10 臺中）。
import { describe, expect, it } from "vitest";
import { REFERENCE_COLUMNS } from "./compare";
import { decodeTextBytes, extractValues, mergeReference, splitByCase } from "./importText";
import { parseLongitude } from "./parse";

const dms = (sign: number, d: number, m: number, s = 0) => sign * 30 + d + m / 60 + s / 3600;

const EXPECTED = {
  lagna: dms(2, 0, 15, 27),
  sun: dms(1, 16, 27, 40.12),
  moon: dms(4, 23, 13, 56),
  mars: dms(11, 6, 43, 51),
  mercury: dms(0, 22, 2, 9),
  jupiter: dms(2, 19, 4, 30),
  venus: dms(0, 8, 0, 12),
  saturn: dms(9, 1, 2, 13),
  rahu: dms(9, 15, 32, 4),
  ketu: dms(3, 15, 32, 4),
};

function expectAll(text: string, digits = 5) {
  const result = extractValues("C001", text);
  for (const [body, degrees] of Object.entries(EXPECTED)) {
    expect(result.values[body as keyof typeof EXPECTED]?.degrees, body).toBeCloseTo(degrees, digits);
  }
  return result;
}

describe("常見的版面", () => {
  it("度在前、星座在中間，後面還有其他欄位", () => {
    const result = expectAll(`
Body                    Longitude           Nakshatra  Pada  Rasi  Navamsa

Lagna                    0 Ge 15' 27.00"    Mrig       3     Ge    Li
Sun - PK                16 Ta 27' 40.12"    Rohi       3     Ta    Ge
Moon - AmK              23 Le 13' 56.00"    PPha       3     Le    Li
Mars - GK                6 Pi 43' 51.00"    UBha       1     Pi    Le
Mercury - BK            22 Ar 02' 09.00"    Bhar       3     Ar    Li
Jupiter - MK            19 Ge 04' 30.00"    Ardr       4     Ge    Pi
Venus - PiK              8 Ar 00' 12.00"    Aswi       3     Ar    Ge
Saturn (R) - DK          1 Cp 02' 13.00"    USha       2     Cp    Cp
Rahu - AK               15 Cp 32' 04.00"    Srav       2     Cp    Ta
Ketu                    15 Cn 32' 04.00"    Push       4     Cn    Sc
`);
    expect(result.conflicts).toEqual([]);
    expect(Object.values(result.values).every((v) => v.precision === "second")).toBe(true);
    expect(result.values.sun?.text).toBe("Ta 16°27'40.12\"");
  });

  it("星座在前，以符號分隔", () => {
    expectAll(`
Ascendant: Gemini 00°15'27"
Sun: Taurus 16°27'40.12"
Moon: Leo 23°13'56"
Mars: Pisces 06°43'51"
Mercury: Aries 22°02'09"
Jupiter: Gemini 19°04'30"
Venus: Aries 08°00'12"
Saturn: Capricorn 01°02'13" R
Rahu: Capricorn 15°32'04"
Ketu: Cancer 15°32'04"
`);
  });

  it("以連字號分隔、用梵文名稱，以 Tab 分欄", () => {
    expectAll(
      [
        "Lagna\tMithuna\t00-15-27",
        "Surya\tVrishabha\t16-27-40.12",
        "Chandra\tSimha\t23-13-56",
        "Kuja\tMeena\t06-43-51",
        "Budha\tMesha\t22-02-09",
        "Guru\tMithuna\t19-04-30",
        "Shukra\tMesha\t08-00-12",
        "Shani\tMakara\t01-02-13",
        "Rahu\tMakara\t15-32-04",
        "Ketu\tKarka\t15-32-04",
      ].join("\n"),
    );
  });

  it("中文名稱，星座在後", () => {
    expectAll(`
上升　00°15′27″ 雙子座
太陽　16°27′40.12″ 金牛座
月亮　23°13′56″ 獅子座
火星　06°43′51″ 雙魚座
水星　22°02′09″ 牡羊座
木星　19°04′30″ 雙子座
金星　08°00′12″ 牡羊座
土星　01°02′13″ 摩羯座（逆行）
羅睺　15°32′04″ 摩羯座
計都　15°32′04″ 巨蟹座
`);
  });

  it("從牡羊 0 度起算的度分秒，縮寫名稱", () => {
    expectAll(`
As  60°15'27"
Su  46°27'40.12"
Mo  143°13'56"
Ma  336°43'51"
Me  22°02'09"
Ju  79°04'30"
Ve  8°00'12"
Sa  271°02'13"
Ra  285°32'04"
Ke  105°32'04"
`);
  });
});

describe("謹慎處理", () => {
  it("來源只寫到角分時照實記錄，後面的 Pada 數字不會被當成秒", () => {
    const result = extractValues("C001", "Sun   Ta 16°27'   3   Ge\nMoon  23 Le 13   3  Le");
    expect(result.values.sun).toMatchObject({ precision: "minute", text: "Ta 16°27'" });
    expect(result.values.sun?.degrees).toBeCloseTo(dms(1, 16, 27), 6);
    expect(result.values.moon).toMatchObject({ precision: "minute", text: "Le 23°13'" });
  });

  it("其他表格裡以星名開頭的行不會被當成黃經", () => {
    const text = `
Sun   1995-07-26
Moon  2001-07-26
Mars  432.5  61.2
Mar 12 2005
Sun   Ta  Ge  Cn  Le
Jupiter 5 4 6 3 5 4 2
Moon Nakshatra: Purva Phalguni 3
Saturn is retrograde
日期 1990 06 01
月 6 日 1
`;
    expect(extractValues("C001", text).values).toEqual({});
  });

  it("超出範圍的值不收", () => {
    const result = extractValues("C001", "Sun 31 Ta 27' 40\"\nMoon 23 Le 61' 00\"\nMars 400°00'00\"");
    expect(result.values).toEqual({});
  });

  it("同一項出現兩個不同的值：採用先出現的，並回報", () => {
    const result = extractValues("C001", "Sun 16 Ta 27' 40\"\nSun 12 Ge 30' 00\"\nSun  Ta 16°27'40\"");
    expect(result.values.sun?.degrees).toBeCloseTo(dms(1, 16, 27, 40), 6);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]).toMatchObject({ field: "sun", ignored: "Sun 12 Ge 30' 00\"" });
  });

  it("讀得到 ayanamsa", () => {
    expect(extractValues("C001", "Lahiri Ayanamsa: 23-43-23.45").values.ayanamsa?.degrees).toBeCloseTo(dms(0, 23, 43, 23.45), 6);
    expect(extractValues("C001", "Ayanāṃśa  23°43'23\"").values.ayanamsa?.text).toBe("23°43'23\"");
    expect(extractValues("C001", "歲差：23°43′").values.ayanamsa?.precision).toBe("minute");
    expect(extractValues("C001", "Ayanamsa: Lahiri").values.ayanamsa).toBeUndefined();
  });

  it("寫進表格的文字，比對時讀得回同一個值", () => {
    const result = extractValues("C001", "Sun 16 Ta 27' 40.12\"\nMoon Le 23°13'\nAyanamsa 23-43-23.45");
    for (const value of Object.values(result.values)) {
      const parsed = parseLongitude(value.text);
      expect(parsed?.ok && parsed.value).toBeCloseTo(value.degrees, 9);
    }
  });
});

describe("分配給各張盤", () => {
  it("檔名帶編號：一張盤一個檔案", () => {
    const split = splitByCase([
      { name: "C001.txt", text: "Sun 16 Ta 27' 40\"" },
      { name: "export-c017.txt", text: "Sun 1 Ar 00' 00\"" },
      { name: "notes.txt", text: "隨手筆記" },
      { name: "ABC0012.txt", text: "不是案例編號" },
    ]);
    expect([...split.blocks.keys()]).toEqual(["C001", "C017"]);
    expect(split.unassigned).toEqual(["notes.txt", "ABC0012.txt"]);
  });

  it("多張盤放在同一個檔案，以單獨一行的編號分隔", () => {
    const split = splitByCase([
      { name: "all.txt", text: "前言\nC001\nSun 16 Ta 27' 40\"\n\n=== C002 ===\nSun 1 Ar 00' 00\"\n[C003]\nSun 2 Ar 00' 00\"\n" },
    ]);
    expect([...split.blocks.keys()]).toEqual(["C001", "C002", "C003"]);
    expect(extractValues("C002", split.blocks.get("C002")!).values.sun?.degrees).toBeCloseTo(1, 6);
    expect(split.unassigned).toEqual([]);
  });

  it("同一個編號出現在兩處會回報", () => {
    const split = splitByCase([
      { name: "C001.txt", text: "Sun 16 Ta 27' 40\"" },
      { name: "C001-b.txt", text: "Moon 23 Le 13' 56\"" },
    ]);
    expect(split.duplicates).toEqual(["C001"]);
    expect(Object.keys(extractValues("C001", split.blocks.get("C001")!).values).sort()).toEqual(["moon", "sun"]);
  });

  it("記事本存成 Unicode（UTF-16）或 Big5 的檔案都讀得進來", () => {
    const text = "太陽 16°27′40″ 金牛座";
    const utf16 = new Uint8Array(2 + text.length * 2);
    utf16.set([0xff, 0xfe]);
    for (let i = 0; i < text.length; i++) {
      utf16[2 + i * 2] = text.charCodeAt(i) & 0xff;
      utf16[3 + i * 2] = text.charCodeAt(i) >> 8;
    }
    expect(decodeTextBytes(utf16)).toBe(text);
    expect(decodeTextBytes(new TextEncoder().encode(`﻿${text}`))).toBe(text);
    // 「金牛」的 Big5 編碼
    expect(decodeTextBytes(new Uint8Array([0xaa, 0xf7, 0xa4, 0xfb]))).toBe("金牛");
  });
});

describe("併進參考值表格", () => {
  const ids = ["C001", "C002", "C003"];
  const imported = [extractValues("C001", "Sun 16 Ta 27' 40\"\nMoon 23 Le 13' 56\"")];

  it("填進空白的格子，其他欄位與其他列原樣保留", () => {
    const existing: Record<string, string>[] = [
      { id: "C001", sun: "", dasha_end: "1995-07-26", notes: "手動" },
      { id: "C002", sun: "Ar 01°00'00\"" },
    ];
    const { header, rows, stats } = mergeReference(existing, ids, imported, false);
    expect(header).toEqual([...REFERENCE_COLUMNS]);
    expect(rows).toHaveLength(3);
    const cell = (row: number, column: string) => rows[row][header.indexOf(column)];
    expect(cell(0, "sun")).toBe("Ta 16°27'40\"");
    expect(cell(0, "moon")).toBe("Le 23°13'56\"");
    expect(cell(0, "dasha_end")).toBe("1995-07-26");
    expect(cell(0, "notes")).toBe("手動");
    expect(cell(1, "sun")).toBe("Ar 01°00'00\"");
    expect(cell(2, "id")).toBe("C003");
    expect(stats).toMatchObject({ filled: 2, overwritten: 0, kept: [] });
  });

  it("已經填好的不同值預設保留，並回報", () => {
    const existing = [{ id: "C001", sun: "Ta 16°27'41\"" }];
    const { rows, header, stats } = mergeReference(existing, ids, imported, false);
    expect(rows[0][header.indexOf("sun")]).toBe("Ta 16°27'41\"");
    expect(stats.filled).toBe(1);
    expect(stats.kept).toEqual([{ id: "C001", column: "sun", existing: "Ta 16°27'41\"", imported: "Ta 16°27'40\"" }]);
  });

  it("指定取代時才蓋掉", () => {
    const existing = [{ id: "C001", sun: "Ta 16°27'41\"" }];
    const { rows, header, stats } = mergeReference(existing, ids, imported, true);
    expect(rows[0][header.indexOf("sun")]).toBe("Ta 16°27'40\"");
    expect(stats).toMatchObject({ filled: 1, overwritten: 1, kept: [] });
  });

  it("重複匯入同樣的內容不會有任何變動", () => {
    const first = mergeReference([], ids, imported, false);
    const records = first.rows.map((r) => Object.fromEntries(first.header.map((h, i) => [h, r[i]])));
    const second = mergeReference(records, ids, imported, false);
    expect(second.stats).toEqual({ filled: 0, kept: [], overwritten: 0 });
    expect(second.rows).toEqual(first.rows);
  });

  it("表格裡多出來的欄位會保留", () => {
    const { header, rows } = mergeReference([{ id: "C001", my_column: "x" }], ids, imported, false);
    expect(header.at(-1)).toBe("my_column");
    expect(rows[0].at(-1)).toBe("x");
  });
});
