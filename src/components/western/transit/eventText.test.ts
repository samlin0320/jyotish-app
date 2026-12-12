// SPDX-License-Identifier: AGPL-3.0-only
// 行事曆標題與內文的測試。事件是手工組的虛構資料。
import { describe, expect, it } from "vitest";
import type { AspectRow, IngressRow } from "@/western/eventFilters";
import { eventDescription, eventKeywords, eventSummary, toCalendarEvent } from "./eventText";
import { houseNoteZh, houseTitleZh, rolesZh } from "./maleficNames";

function row(part: Partial<AspectRow>): AspectRow {
  return {
    kind: "aspect",
    utc: Date.UTC(2030, 11, 6, 3, 15),
    moving: "venus",
    natal: "mars",
    type: "conjunction",
    angle: 0,
    longitude: 125,
    retrograde: false,
    natalHouse: 4,
    movingHouse: 4,
    natalRules: [],
    tags: [],
    ...part,
  };
}

describe("標題", () => {
  it("照「流年星 … 本命 … 落幾宮」的格式", () => {
    expect(eventSummary(row({}))).toBe("流年星 金星♀ 獅子 合相 ☌ 本命 火星♂ 落4宮");
  });

  it("本命星是命主星或凶宮主星時寫在後面", () => {
    expect(eventSummary(row({ natal: "mercury", type: "trine", natalHouse: 10, natalRules: [8, 11] }))).toBe(
      "流年星 金星♀ 獅子 三分相 △ 本命 水星☿(8宮主) 落10宮",
    );
    expect(eventSummary(row({ natalRules: [1, 6] }))).toBe("流年星 金星♀ 獅子 合相 ☌ 本命 火星♂(命主星、6宮主) 落4宮");
  });

  it("出生時間不明時不寫落幾宮；沒有符號的點只寫名稱", () => {
    expect(eventSummary(row({ natal: "asc", natalHouse: null, movingHouse: null }))).toBe(
      "流年星 金星♀ 獅子 合相 ☌ 本命 上升",
    );
  });

  it("宮主星的身分只列命主星與第 3、6、8、12 宮", () => {
    expect(rolesZh([1, 8])).toBe("命主星、8宮主");
    expect(rolesZh([3, 12])).toBe("3宮主、12宮主");
    expect(rolesZh([2, 7])).toBe("");
    expect(rolesZh([])).toBe("");
  });
});

describe("內文", () => {
  it("關鍵字說明提到兩顆星、相位與兩個宮位", () => {
    const text = eventKeywords(row({ movingHouse: 9 }));
    expect(text).toContain("流年金星");
    expect(text).toContain("本命火星");
    expect(text).toContain("合相");
    expect(text).toContain("第 4 宮");
    expect(text).toContain("第 9 宮");
  });

  it("寫明時間、宮位、標記與凶星的理由，並註明不是 AI 解讀", () => {
    const text = eventDescription(
      row({ retrograde: true, tags: ["natalMalefic", "movingHouse"] }),
      "Asia/Taipei",
      "在天秤座落陷",
    );
    expect(text).toContain("（Asia/Taipei）");
    expect(text).toContain("逆行");
    expect(text).toContain("走在本命第 4 宮");
    expect(text).toContain("標記：本命凶星、行運入凶宮");
    expect(text).toContain("本命火星是凶星：在天秤座落陷");
    expect(text).toContain("不是 AI 解讀");
  });

  it("出生時間不明時不提宮位", () => {
    const text = eventDescription(row({ natalHouse: null, movingHouse: null }), "Asia/Taipei", undefined);
    expect(text).not.toContain("宮");
  });
});

describe("轉成行事曆事件", () => {
  it("同一筆事件的識別碼每次都一樣，不同命盤不會撞在一起", () => {
    const a = toCalendarEvent(row({}), "Asia/Taipei", "p1", undefined);
    const b = toCalendarEvent(row({}), "Asia/Taipei", "p1", undefined);
    const c = toCalendarEvent(row({}), "Asia/Taipei", "p2", undefined);
    expect(a.uid).toBe(b.uid);
    expect(a.uid).not.toBe(c.uid);
    expect(a.utc).toBe(Date.UTC(2030, 11, 6, 3, 15));
    expect(a.summary).toBe(eventSummary(row({})));
  });
});

describe("凶宮的別名與順序", () => {
  it("第 3、6、8、12 宮依序是死亡順序 1 到 4，第 3 宮沒有別名", () => {
    expect([3, 6, 8, 12].map(houseTitleZh)).toEqual([
      "3宮(死亡順序1)",
      "6宮 疾病宮(死亡順序2)",
      "8宮 危險宮(死亡順序3)",
      "12宮 因果宮(死亡順序4)",
    ]);
    expect(houseNoteZh(8)).toBe("危險宮(死亡順序3)");
    expect(houseNoteZh(3)).toBe("(死亡順序1)");
  });

  it("其他宮位只寫宮數", () => {
    for (const h of [1, 2, 4, 5, 7, 9, 10, 11]) {
      expect(houseTitleZh(h)).toBe(`${h}宮`);
      expect(houseNoteZh(h)).toBe("");
    }
  });

  it("相位事件的標題與內文在凶宮後面帶別名與順序", () => {
    const e = row({ natalHouse: 8, movingHouse: 6 });
    expect(eventSummary(e)).toBe("流年星 金星♀ 獅子 合相 ☌ 本命 火星♂ 落8宮 危險宮(死亡順序3)");
    expect(eventDescription(e, "Asia/Taipei", undefined)).toContain("走在本命第 6 宮 疾病宮(死亡順序2)");
  });
});

describe("進宮事件的文字", () => {
  const ingress = (part: Partial<IngressRow>): IngressRow => ({
    kind: "ingress",
    utc: Date.UTC(2030, 11, 6, 3, 15),
    moving: "mars",
    house: 12,
    fromHouse: 11,
    movingHouse: 12,
    longitude: 195,
    backward: false,
    retrograde: false,
    tags: ["movingHouse", "movingMalefic"],
    ...part,
  });

  it("標題照「流年星 … 進入 本命 幾宮」的格式", () => {
    expect(eventSummary(ingress({}))).toBe("流年星 火星♂ 天秤 進入 本命 12宮 因果宮(死亡順序4)");
  });

  it("行星逆行跨回前一宮寫「逆行退回」；月交點本來就往回走，仍寫「進入」", () => {
    const back = ingress({ house: 11, fromHouse: 12, movingHouse: 11, backward: true, retrograde: true });
    expect(eventSummary(back)).toBe("流年星 火星♂ 天秤 逆行退回 本命 11宮");
    expect(eventSummary({ ...back, moving: "northNode" })).toBe("流年星 北交點☊ 天秤 進入 本命 11宮");
  });

  it("內文寫明從哪一宮進入哪一宮、標記與兩宮的主題，不提本命星", () => {
    const text = eventDescription(ingress({}), "Asia/Taipei", "不該出現的理由");
    expect(text).toContain("2030-12-06 11:15（Asia/Taipei）");
    expect(text).toContain("流年火星在天秤座，順行，從本命第 11 宮進入第 12 宮 因果宮(死亡順序4)");
    expect(text).toContain("標記：行運入凶宮、行運凶星");
    expect(text).toContain("不是 AI 解讀");
    expect(text).toContain("這一宮的主題是隱藏的事、休養、住院、內在課題");
    expect(text).toContain("在這之前走在第 11 宮（朋友、團體、願望）");
    expect(text).not.toContain("不該出現的理由");
    expect(eventKeywords(ingress({}))).not.toContain("本命火星");
  });

  it("行事曆識別碼和相位事件不會撞在一起，同一刻進不同宮也不同", () => {
    const a = toCalendarEvent(ingress({}), "Asia/Taipei", "p1", undefined);
    const b = toCalendarEvent(ingress({ house: 1, fromHouse: 12, movingHouse: 1 }), "Asia/Taipei", "p1", undefined);
    const c = toCalendarEvent(row({ moving: "mars" }), "Asia/Taipei", "p1", undefined);
    expect(a.uid).toContain("-mars-ingress-12-");
    expect(new Set([a.uid, b.uid, c.uid]).size).toBe(3);
    expect(a.summary).toBe("流年星 火星♂ 天秤 進入 本命 12宮 因果宮(死亡順序4)");
  });
});
