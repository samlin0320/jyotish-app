// SPDX-License-Identifier: AGPL-3.0-only
// Mood Avastha 的測試。位置都是手工排的虛構盤面：先讓七曜各在自己的星座，再挪動要看的那幾顆。
import { describe, expect, it } from "vitest";
import type { GrahaId } from "../types";
import { moodAvasthas, type MoodGraha, type MoodState } from "./moodAvastha";

type Placement = readonly [rashi: number, degree: number];

/** 七曜都在自己的星座、星座內 10° */
const BASE: Partial<Record<GrahaId, Placement>> = {
  sun: [4, 10],
  moon: [3, 10],
  mars: [0, 10],
  mercury: [5, 10],
  jupiter: [8, 10],
  venus: [6, 10],
  saturn: [10, 10],
};

function layout(overrides: Partial<Record<GrahaId, Placement>>): MoodGraha[] {
  const placed = { ...BASE, ...overrides };
  return (Object.keys(placed) as GrahaId[]).map((id) => {
    const [rashi, degree] = placed[id]!;
    return { id, rashi, degree, longitude: rashi * 30 + degree };
  });
}

/** 某顆星成立的狀態 → 成因星 */
function statesOf(id: GrahaId, overrides: Partial<Record<GrahaId, Placement>>, lagnaRashi: number | null = 0): Partial<Record<MoodState, GrahaId[]>> {
  const row = moodAvasthas({ grahas: layout(overrides), lagnaRashi }).find((r) => r.id === id)!;
  return Object.fromEntries(row.entries.map((entry) => [entry.state, entry.triggers]));
}

describe("Deeptadi", () => {
  it("在旺位星座是 Deepta 與 Garvita，同時依星座主星列出關係狀態", () => {
    const states = statesOf("sun", { sun: [0, 6] });

    expect(states.deepta).toEqual([]);
    expect(states.garvita).toEqual([]);
    expect(states.saanta).toEqual(["mars"]);
    expect(states.khala).toEqual(["mars"]);
  });

  it("在自己的星座是 Swastha，不列關係狀態；主星是凶星時 Khala 的成因就是自己", () => {
    const states = statesOf("saturn", { saturn: [9, 25] });

    expect(states.swastha).toEqual([]);
    expect(states.khala).toEqual(["saturn"]);
    expect(states.saanta ?? states.deena ?? states.duhkhita).toBeUndefined();
    // 摩羯不是土星的 Moolatrikona
    expect(states.garvita).toBeUndefined();
  });

  it("星座主星是中立或敵星時分別是 Deena、Duhkhita；主星不是凶星就沒有 Khala", () => {
    const neutral = statesOf("sun", { sun: [5, 1] });
    const enemy = statesOf("jupiter", { jupiter: [2, 11] });

    expect(neutral.deena).toEqual(["mercury"]);
    expect(neutral.khala).toBeUndefined();
    expect(enemy.duhkhita).toEqual(["mercury"]);
  });

  it("Kopita 只看與太陽的角距是否不到 6°，跨星座也算", () => {
    const near = statesOf("mercury", { mercury: [4, 14] });
    const far = statesOf("mercury", { mercury: [4, 16.5] });
    const acrossSigns = statesOf("mercury", { sun: [4, 29], mercury: [5, 2] });

    expect(near.kopita).toEqual(["sun"]);
    expect(far.kopita).toBeUndefined();
    expect(acrossSigns.kopita).toEqual(["sun"]);
    expect(acrossSigns.kshobhita).toBeUndefined();
  });

  it("Vikala 要同座有兩顆以上凶星；只有一顆不成立", () => {
    const two = statesOf("moon", { moon: [9, 26], saturn: [9, 1], rahu: [9, 19] });
    const one = statesOf("moon", { moon: [9, 26], saturn: [9, 1] });

    expect(two.vikala).toEqual(["saturn", "rahu"]);
    expect(one.vikala).toBeUndefined();
  });
});

describe("Lajjitadi", () => {
  it("Kshudhita：同座的敵星排在前面，投相位的敵星排在後面", () => {
    // 土星在雙魚：月亮同座；太陽在處女，第 7 座相位照到雙魚
    const states = statesOf("saturn", { saturn: [11, 24], moon: [11, 3], sun: [5, 0] });

    expect(states.kshudhita).toEqual(["moon", "sun"]);
  });

  it("Kshudhita：與土星同座就成立，即使土星不是它的敵星", () => {
    const states = statesOf("jupiter", { jupiter: [10, 5] });

    expect(states.kshudhita).toEqual(["saturn"]);
  });

  it("Kshudhita：在敵星的星座時，成因是星座主星", () => {
    const states = statesOf("sun", { sun: [9, 5] });

    expect(states.kshudhita).toEqual(["saturn"]);
  });

  it("Trishita：水象星座受凶星相位；有吉星相位就不成立", () => {
    // 月亮在雙魚，太陽在處女照到它
    const afflicted = statesOf("moon", { moon: [11, 3], sun: [5, 0] });
    // 木星移到巨蟹，第 9 座相位也照到雙魚
    const relieved = statesOf("moon", { moon: [11, 3], sun: [5, 0], jupiter: [3, 5] });

    expect(afflicted.trishita).toEqual(["sun"]);
    expect(relieved.trishita).toBeUndefined();
  });

  it("Mudita：同座的吉星、投相位的吉星依序列出", () => {
    // 火星在天秤與金星同座；木星在雙子，第 5 座相位照到天秤
    const states = statesOf("mars", { mars: [6, 20], jupiter: [2, 5] });

    expect(states.mudita).toEqual(["venus", "jupiter"]);
  });

  it("Mudita：在友星的星座時成因是星座主星；只是與友星同座不算", () => {
    // 木星移到雙魚，避免它的相位照到獅子
    const inFriendSign = statesOf("mars", { mars: [4, 20], jupiter: [11, 5] });
    // 水星與太陽（水星的友星）同在水瓶，星座主星土星對水星是中立
    const withFriendOnly = statesOf("mercury", { sun: [10, 17], mercury: [10, 18] });

    expect(inFriendSign.mudita).toEqual(["sun"]);
    expect(withFriendOnly.mudita).toBeUndefined();
  });

  it("Kshobhita：與太陽同座就成立，投相位的凶星一併列為成因", () => {
    // 水星在獅子與太陽同座；土星在水瓶，第 7 座相位照到獅子
    const states = statesOf("mercury", { mercury: [4, 20] });

    expect(states.kshobhita).toEqual(["sun", "saturn"]);
  });

  it("Lajjita：在第 5 宮並與太陽、火星、土星或交點同座；沒有上升時不判定", () => {
    // 上升牡羊，第 5 宮是獅子：水星與太陽、Rahu 同在獅子
    const overrides = { mercury: [4, 20], rahu: [4, 2] } as const;

    const withLagna = statesOf("mercury", overrides, 0);
    const otherHouse = statesOf("mercury", overrides, 1);
    const withoutLagna = statesOf("mercury", overrides, null);

    expect(withLagna.lajjita).toEqual(["sun", "rahu"]);
    expect(otherHouse.lajjita).toBeUndefined();
    expect(withoutLagna.lajjita).toBeUndefined();
  });
});

describe("moodAvasthas", () => {
  it("只回傳七曜，順序固定；狀態依 Deeptadi、Lajjitadi 的順序排列", () => {
    const rows = moodAvasthas({ grahas: layout({ sun: [0, 6], rahu: [1, 0], ketu: [7, 0] }), lagnaRashi: 0 });

    expect(rows.map((r) => r.id)).toEqual(["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"]);
    expect(rows[0].entries.map((e) => e.state)).toEqual(["deepta", "saanta", "khala", "garvita", "kshudhita", "mudita"]);
  });

  it("缺少七曜之一時丟出錯誤", () => {
    const grahas = layout({}).filter((g) => g.id !== "moon");

    expect(() => moodAvasthas({ grahas, lagnaRashi: 0 })).toThrow("moon");
  });
});
