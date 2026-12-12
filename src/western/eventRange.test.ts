// SPDX-License-Identifier: AGPL-3.0-only
// 自訂期間的測試。
import { describe, expect, it } from "vitest";
import { MAX_RANGE_YEARS, localDate, rangeToDates, resolveDateRange, yearsRange } from "./eventRange";

const TZ = "Asia/Taipei";

describe("自訂期間", () => {
  it("開始日 00:00 到結束日隔天 00:00（當地時間）", () => {
    const r = resolveDateRange({ from: "2030-01-01", to: "2030-12-31" }, TZ);
    expect(r).toEqual({
      ok: true,
      from: Date.UTC(2029, 11, 31, 16, 0),
      to: Date.UTC(2030, 11, 31, 16, 0),
    });
  });

  it("同一天也可以，涵蓋整整一天", () => {
    const r = resolveDateRange({ from: "2030-06-15", to: "2030-06-15" }, TZ);
    expect(r.ok && r.to - r.from).toBe(86_400_000);
  });

  it("日期沒填好、順序顛倒、期間太長都會擋下來", () => {
    expect(resolveDateRange({ from: "", to: "2030-01-01" }, TZ)).toEqual({ ok: false, problem: "format" });
    expect(resolveDateRange({ from: "2030/01/01", to: "2030-01-02" }, TZ)).toEqual({ ok: false, problem: "format" });
    expect(resolveDateRange({ from: "2030-02-01", to: "2030-01-01" }, TZ)).toEqual({ ok: false, problem: "order" });
    expect(resolveDateRange({ from: "2020-01-01", to: `${2020 + MAX_RANGE_YEARS}-01-02` }, TZ)).toEqual({
      ok: false,
      problem: "tooLong",
    });
    expect(resolveDateRange(yearsRange(2025, MAX_RANGE_YEARS), TZ).ok).toBe(true);
  });

  it("整年的期間", () => {
    expect(yearsRange(2026)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(yearsRange(2025, 8)).toEqual({ from: "2025-01-01", to: "2032-12-31" });
  });

  it("搜尋區間換回畫面上的起訖日期，結束日不會多一天", () => {
    const r = resolveDateRange({ from: "2030-01-01", to: "2030-12-31" }, TZ);
    expect(r.ok && rangeToDates(r.from, r.to, TZ)).toEqual({ from: "2030-01-01", to: "2030-12-31" });
    expect(localDate(Date.UTC(2030, 0, 1, 15, 59), TZ)).toBe("2030-01-01");
    expect(localDate(Date.UTC(2030, 0, 1, 16, 0), TZ)).toBe("2030-01-02");
  });

  it("有日光節約時間的時區，換日那天也不會少一天或多一天", () => {
    const r = resolveDateRange({ from: "2030-03-10", to: "2030-03-10" }, "America/New_York");
    // 這一天當地只有 23 小時
    expect(r.ok && r.to - r.from).toBe(23 * 3_600_000);
    expect(r.ok && rangeToDates(r.from, r.to, "America/New_York")).toEqual({ from: "2030-03-10", to: "2030-03-10" });
  });
});
