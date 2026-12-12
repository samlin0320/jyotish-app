// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { decodeCsvBytes, parseCsv, parseCsvRecords, toCsv } from "./csv";
import { parseDate, parseGraha, parseLongitude, parseNakshatra, parseOffset, parsePada } from "./parse";

function value<T>(parsed: { ok: true; value: T } | { ok: false; error: string } | null): T {
  if (!parsed || !parsed.ok) throw new Error(`預期解析成功，卻得到 ${JSON.stringify(parsed)}`);
  return parsed.value;
}

describe("黃經的寫法", () => {
  const expected = 30 + 16 + 27 / 60 + 3 / 3600;

  it.each([
    ["Ta 16°27'03\"", expected],
    ["16 Ta 27' 03\"", expected],
    ["16°27′03″ Taurus", expected],
    ["金牛 16°27′03″", expected],
    ["金牛座16度27分03秒", expected],
    ["Vrishabha 16-27-03", expected],
    ["Vṛṣabha 16:27:03", 30 + 16 + 27 / 60 + 3 / 3600],
    ["46.450833", 46.450833],
    ["46°27'03\"", expected],
    ["Ta 16°27'", 30 + 16 + 27 / 60],
    ["Cp 01°02' R", 270 + 1 + 2 / 60],
    ["Cp 01°02' (R)", 270 + 1 + 2 / 60],
    ["1Cp02 Rx", 270 + 1 + 2 / 60],
    ["Pi 29°59'59.9\"", 330 + 29 + 59 / 60 + 59.9 / 3600],
    ["0", 0],
  ])("%s", (text, degrees) => {
    expect(value(parseLongitude(text))).toBeCloseTo(degrees, 6);
  });

  it("空白格回傳 null，表示沒有填", () => {
    expect(parseLongitude("")).toBeNull();
    expect(parseLongitude("   ")).toBeNull();
  });

  it.each(["abc", "Xx 12°00'", "Ta 31°00'", "Ta 16°61'", "361", "-5", "16.5°27'", "1 2 3 4", "Ta Ge 5°"])(
    "看不懂的寫法回報錯誤，不猜：%s",
    (text) => {
      expect(parseLongitude(text)?.ok).toBe(false);
    },
  );
});

describe("其他欄位", () => {
  it("月宿可以填序號或名稱", () => {
    expect(value(parseNakshatra("1"))).toBe(0);
    expect(value(parseNakshatra("27"))).toBe(26);
    expect(value(parseNakshatra("Purva Phalguni"))).toBe(10);
    expect(value(parseNakshatra("P.Phalguni".replace("P.", "Purva ")))).toBe(10);
    expect(value(parseNakshatra("Aśvinī"))).toBe(0);
    expect(value(parseNakshatra("uttarashadha"))).toBe(20);
    expect(parseNakshatra("28")?.ok).toBe(false);
    expect(parseNakshatra("Nowhere")?.ok).toBe(false);
  });

  it("Pada 只接受 1 到 4", () => {
    expect(value(parsePada("3"))).toBe(3);
    expect(parsePada("5")?.ok).toBe(false);
    expect(parsePada("1.5")?.ok).toBe(false);
  });

  it("星的名稱接受英文、梵文拼音、縮寫與中文", () => {
    expect(value(parseGraha("Venus"))).toBe("venus");
    expect(value(parseGraha("Shukra"))).toBe("venus");
    expect(value(parseGraha("Ve"))).toBe("venus");
    expect(value(parseGraha("金星"))).toBe("venus");
    expect(value(parseGraha("Ma"))).toBe("mars");
    expect(value(parseGraha("Me"))).toBe("mercury");
    expect(value(parseGraha("Mo"))).toBe("moon");
    expect(value(parseGraha("羅睺"))).toBe("rahu");
    expect(parseGraha("Pluto")?.ok).toBe(false);
  });

  it("日期接受 Excel 會改寫成的格式，並檢查日期是否存在", () => {
    expect(value(parseDate("1970-01-02"))).toBe(1);
    expect(value(parseDate("1995/7/26"))).toBe(value(parseDate("1995-07-26")));
    expect(value(parseDate("1969-12-31"))).toBe(-1);
    expect(parseDate("1995-02-30")?.ok).toBe(false);
    expect(parseDate("26/07/1995")?.ok).toBe(false);
  });

  it("UTC 時差換成分鐘", () => {
    expect(value(parseOffset("+08:00"))).toBe(480);
    expect(value(parseOffset("8"))).toBe(480);
    expect(value(parseOffset("-5:30"))).toBe(-330);
    expect(value(parseOffset("UTC+9"))).toBe(540);
    expect(value(parseOffset("5.5"))).toBe(330);
    expect(value(parseOffset("−10:30"))).toBe(-630);
    expect(value(parseOffset("+05:53:20"))).toBeCloseTo(353.333, 2);
    expect(parseOffset("east")?.ok).toBe(false);
    expect(parseOffset("+25:00")?.ok).toBe(false);
  });
});

describe("CSV", () => {
  it("寫出再讀回來，內容不變（含逗號、引號、換行）", () => {
    const header = ["id", "sun", "notes"];
    const rows = [
      ["C001", "Ta 16°27'03\"", "有,逗號"],
      ["C002", "", "第一行\n第二行"],
    ];
    const text = toCsv(header, rows);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(parseCsv(text)).toEqual([header, ...rows]);
  });

  it("以欄名讀取，忽略空白列與欄位前後的空白", () => {
    const records = parseCsvRecords("id, sun ,moon\r\nC001, Ta 1°00' ,\r\n\r\n,,\r\nC002,,Le 2°00'\r\n");
    expect(records).toEqual([
      { id: "C001", sun: "Ta 1°00'", moon: "" },
      { id: "C002", sun: "", moon: "Le 2°00'" },
    ]);
  });

  it("不是 UTF-8 的檔案改用 Big5 解讀", () => {
    // 「金牛」的 Big5 編碼
    const big5 = new Uint8Array([0x69, 0x64, 0x0a, 0xaa, 0xf7, 0xa4, 0xfb, 0x0a]);
    const decoded = decodeCsvBytes(big5);
    expect(decoded.encoding).toBe("big5");
    expect(decoded.text).toBe("id\n金牛\n");
    expect(decodeCsvBytes(new TextEncoder().encode("id\n金牛\n")).encoding).toBe("utf-8");
  });
});
