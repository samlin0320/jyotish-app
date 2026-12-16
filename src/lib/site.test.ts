// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { SITE_HOME, VEDIC_HOST_PATTERN, chartPathAfterSave, siteOfHost } from "./site";

describe("siteOfHost", () => {
  it("以 vedic. 開頭的主機是印度盤站，帶連接埠或大寫也一樣", () => {
    expect(siteOfHost("vedic.example.com")).toBe("vedic");
    expect(siteOfHost("vedic.localhost:3000")).toBe("vedic");
    expect(siteOfHost("VEDIC.Example.com")).toBe("vedic");
  });

  it("其他主機都是主站", () => {
    expect(siteOfHost("astro.example.com")).toBe("main");
    expect(siteOfHost("localhost:3000")).toBe("main");
    expect(siteOfHost("192.168.1.10:3000")).toBe("main");
  });

  it("名稱裡只是含有 vedic 的主機不算印度盤站", () => {
    expect(siteOfHost("astro-vedic.example.com")).toBe("main");
    expect(siteOfHost("myvedic.example.com")).toBe("main");
    expect(siteOfHost("vedic")).toBe("main");
  });

  it("沒有 Host 標頭時當主站", () => {
    expect(siteOfHost(null)).toBe("main");
    expect(siteOfHost(undefined)).toBe("main");
    expect(siteOfHost("")).toBe("main");
  });

  it("樣式字串可以直接當成整串比對的正規表示式", () => {
    expect(new RegExp(`^${VEDIC_HOST_PATTERN}$`).test("vedic.example.com")).toBe(true);
    expect(new RegExp(`^${VEDIC_HOST_PATTERN}$`).test("astro.example.com")).toBe(false);
  });
});

describe("SITE_HOME", () => {
  it("主站首頁是西洋命盤清單，印度盤站首頁是印度命盤清單", () => {
    expect(SITE_HOME).toEqual({ main: "/western", vedic: "/vedic" });
  });
});

describe("chartPathAfterSave", () => {
  it("從西洋盤那邊進來的，存檔後回西洋本命盤", () => {
    expect(chartPathAfterSave("abc", "western")).toBe("/western/chart?id=abc");
  });

  it("沒有指定或指定了不認得的值，存檔後去印度盤", () => {
    expect(chartPathAfterSave("abc", null)).toBe("/chart?id=abc");
    expect(chartPathAfterSave("abc", "https://example.com")).toBe("/chart?id=abc");
  });

  it("命盤代號會編碼", () => {
    expect(chartPathAfterSave("a b&c", "western")).toBe("/western/chart?id=a%20b%26c");
  });
});
