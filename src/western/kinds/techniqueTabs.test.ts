// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { CHART_KINDS, chartKindHref } from "./registry";
import { TECHNIQUE_TAB_IDS, chartKindOfTechniqueTab, techniqueTabFromQuery } from "./techniqueTabs";

describe("techniqueTabFromQuery", () => {
  it("認得的代號原樣回傳", () => {
    for (const id of TECHNIQUE_TAB_IDS) expect(techniqueTabFromQuery(id)).toBe(id);
  });

  it("沒有帶、空字串或不認得的值回到第一個分頁", () => {
    expect(techniqueTabFromQuery(null)).toBe("dignities");
    expect(techniqueTabFromQuery(undefined)).toBe("dignities");
    expect(techniqueTabFromQuery("")).toBe("dignities");
    expect(techniqueTabFromQuery("Firdaria")).toBe("dignities");
    expect(techniqueTabFromQuery("<script>")).toBe("dignities");
  });
});

describe("chartKindOfTechniqueTab", () => {
  it("法達與小限對應盤種列上同名的盤種，其餘分頁不是盤種", () => {
    expect(chartKindOfTechniqueTab("firdaria")).toBe("firdaria");
    expect(chartKindOfTechniqueTab("profection")).toBe("profection");
    expect(chartKindOfTechniqueTab("lots")).toBeNull();
  });
});

describe("盤種列連到古典技法頁的連結", () => {
  it("法達、小限的連結帶的 ?tab= 都是這一頁認得的分頁，而且會開到同名的盤種", () => {
    const linked = CHART_KINDS.filter((kind) => kind.path === "/western/techniques");

    expect(linked.map((kind) => kind.id)).toEqual(["firdaria", "profection"]);
    for (const kind of linked) {
      const query = new URL(chartKindHref(kind, "p1"), "http://example.test").searchParams;
      expect(query.get("id")).toBe("p1");
      expect(chartKindOfTechniqueTab(techniqueTabFromQuery(query.get("tab")))).toBe(kind.id);
    }
  });
});
