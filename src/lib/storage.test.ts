// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { DEFAULT_RASHI_DASHA_OPTIONS } from "@/core/rashiDashaOptions";
import { DEFAULT_PREFS, mergePrefs } from "./storage";

describe("mergePrefs：星座大運的細部選項", () => {
  it("沒存過就用預設；存壞了的欄位退回預設，其餘照留", () => {
    expect(mergePrefs({}).rashiDasha).toEqual(DEFAULT_RASHI_DASHA_OPTIONS);
    const broken = mergePrefs({ rashiDasha: { ...DEFAULT_RASHI_DASHA_OPTIONS, charaSchool: "不存在的流派" } as never });
    expect(broken.rashiDasha).toEqual(DEFAULT_RASHI_DASHA_OPTIONS);
    expect(mergePrefs({ rashiDasha: "壞掉" as never }).rashiDasha).toEqual(DEFAULT_RASHI_DASHA_OPTIONS);
  });
});

describe("mergePrefs", () => {
  it("沒存過的欄位用預設值", () => {
    const prefs = mergePrefs({ termDisplay: "zh" });
    expect(prefs.termDisplay).toBe("zh");
    expect(prefs.ayanamsa).toBe(DEFAULT_PREFS.ayanamsa);
    expect(prefs.dashaYearDays).toBe(365.256364);
  });

  it("舊版存下來的 365.25 是當時的預設值，換成新的預設（恆星年）", () => {
    expect(mergePrefs({ dashaYearDays: 365.25 }).dashaYearDays).toBe(365.256364);
  });

  it("舊版自己選過的其他年天數不動", () => {
    expect(mergePrefs({ dashaYearDays: 360 }).dashaYearDays).toBe(360);
    expect(mergePrefs({ dashaYearDays: 365.2422 }).dashaYearDays).toBe(365.2422);
  });

  it("新版之後再選 365.25 會照存", () => {
    expect(mergePrefs({ dashaYearDays: 365.25, prefsVersion: 2 }).dashaYearDays).toBe(365.25);
  });

  it("第 3 版以前存下來的「計入折射」不是使用者選的，換成預設的關", () => {
    expect(mergePrefs({ prefsVersion: 2, sunriseRefraction: true }).sunriseRefraction).toBe(false);
    expect(mergePrefs({ sunriseRefraction: true }).sunriseRefraction).toBe(false);
  });

  it("D150 名稱體系：認得的照存，不認得的退回預設", () => {
    expect(mergePrefs({}).nadiamsaNaming).toBe("deva-keralam");
    expect(mergePrefs({ nadiamsaNaming: "cg-rajan" }).nadiamsaNaming).toBe("cg-rajan");
    expect(mergePrefs({ nadiamsaNaming: "nope" }).nadiamsaNaming).toBe("deva-keralam");
  });

  it("第 3 版以後選了「計入折射」就照存", () => {
    expect(mergePrefs({ prefsVersion: 3, sunriseRefraction: true }).sunriseRefraction).toBe(true);
  });
});

describe("自訂歲差的設定", () => {
  it("沒有存過時用預設值", () => {
    expect(mergePrefs({}).customAyanamsa).toBe(DEFAULT_PREFS.customAyanamsa);
  });

  it("保留合法的數值", () => {
    expect(mergePrefs({ ayanamsa: "custom", customAyanamsa: 22.5 }).customAyanamsa).toBe(22.5);
  });

  it("存下來的數值不合法時退回預設", () => {
    expect(mergePrefs({ customAyanamsa: Number.NaN }).customAyanamsa).toBe(DEFAULT_PREFS.customAyanamsa);
    expect(mergePrefs({ customAyanamsa: 999 }).customAyanamsa).toBe(DEFAULT_PREFS.customAyanamsa);
    expect(mergePrefs({ customAyanamsa: "24" as unknown as number }).customAyanamsa).toBe(DEFAULT_PREFS.customAyanamsa);
  });
});
