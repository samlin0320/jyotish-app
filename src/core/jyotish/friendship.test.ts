// SPDX-License-Identifier: AGPL-3.0-only
// 敵友關係的測試。盤面資料全部是虛構的星座位置。
import { describe, expect, it } from "vitest";
import { EXALTATION, MOOLATRIKONA, RASHI_LORDS } from "../constants";
import type { ChartFacts } from "../types";
import {
  SEVEN_IDS,
  TEMPORAL_FRIEND_PLACES,
  compoundRelation,
  computeFriendship,
  friendshipOf,
  naturalRelation,
  naturalTable,
  placeFrom,
  temporalRelation,
  type CompoundRelation,
  type FriendshipPositions,
  type NaturalRelation,
  type SevenId,
} from "./friendship";

/** 虛構盤：太陽牡羊、月亮金牛、火星摩羯、水星雙魚、木星巨蟹、金星雙魚、土星天秤 */
const SAMPLE: FriendshipPositions = { sun: 0, moon: 1, mars: 9, mercury: 11, jupiter: 3, venus: 11, saturn: 6 };

describe("自然關係（Naisargika）", () => {
  it("與 BPHS 的 Moolatrikona 推導規則一致", () => {
    // 從 Moolatrikona 星座起算第 2、4、5、8、9、12 座的主星，加上旺位星座的主星，是友；
    // 其餘星座的主星是敵；兩邊都算到的是中立。本身的 Moolatrikona 星座不列入判定。
    const friendPlaces = [2, 4, 5, 8, 9, 12];
    for (const of of SEVEN_IDS) {
      const mt = MOOLATRIKONA[of]!.rashi;
      const exaltation = EXALTATION[of]!.rashi;
      const asFriend = new Set<string>();
      const asEnemy = new Set<string>();
      for (let rashi = 0; rashi < 12; rashi++) {
        const lord = RASHI_LORDS[rashi];
        if (lord === of) continue;
        const place = placeFrom(mt, rashi);
        if (friendPlaces.includes(place) || rashi === exaltation) asFriend.add(lord);
        else asEnemy.add(lord);
      }
      for (const toward of SEVEN_IDS) {
        if (toward === of) continue;
        const derived: NaturalRelation =
          asFriend.has(toward) && asEnemy.has(toward) ? "neutral" : asFriend.has(toward) ? "friend" : "enemy";
        expect(`${of}→${toward}:${naturalRelation(of, toward)}`).toBe(`${of}→${toward}:${derived}`);
      }
    }
  });

  it("每顆星對其餘六顆各有一個關係，對角線是空的", () => {
    const table = naturalTable();
    expect(table).toHaveLength(7);
    table.forEach((row, i) => {
      expect(row).toHaveLength(7);
      row.forEach((cell, j) => {
        if (i === j) expect(cell).toBeNull();
        else expect(["friend", "neutral", "enemy"]).toContain(cell);
      });
    });
  });

  it("對稱性：21 對之中有 10 對雙方看法相同，其餘 11 對不同", () => {
    const asymmetric: string[] = [];
    let symmetric = 0;
    for (let i = 0; i < 7; i++) {
      for (let j = i + 1; j < 7; j++) {
        const a = SEVEN_IDS[i];
        const b = SEVEN_IDS[j];
        const ab = naturalRelation(a, b);
        const ba = naturalRelation(b, a);
        if (ab === ba) symmetric++;
        else asymmetric.push(`${a}→${b}:${ab} / ${b}→${a}:${ba}`);
      }
    }
    expect(symmetric).toBe(10);
    // 這張表本來就不是對稱的；不對稱的十一對固定如下。
    expect(asymmetric).toEqual([
      "sun→mercury:neutral / mercury→sun:friend",
      "moon→mars:neutral / mars→moon:friend",
      "moon→mercury:friend / mercury→moon:enemy",
      "moon→jupiter:neutral / jupiter→moon:friend",
      "moon→venus:neutral / venus→moon:enemy",
      "moon→saturn:neutral / saturn→moon:enemy",
      "mars→mercury:enemy / mercury→mars:neutral",
      "mars→saturn:neutral / saturn→mars:enemy",
      "mercury→jupiter:neutral / jupiter→mercury:enemy",
      "mercury→saturn:neutral / saturn→mercury:friend",
      "jupiter→venus:enemy / venus→jupiter:neutral",
    ]);
  });

  it("互相視為友的組合有六對", () => {
    const mutual: string[] = [];
    for (let i = 0; i < 7; i++) {
      for (let j = i + 1; j < 7; j++) {
        const a = SEVEN_IDS[i];
        const b = SEVEN_IDS[j];
        if (naturalRelation(a, b) === "friend" && naturalRelation(b, a) === "friend") mutual.push(`${a}-${b}`);
      }
    }
    expect(mutual).toEqual([
      "sun-moon",
      "sun-mars",
      "sun-jupiter",
      "mars-jupiter",
      "mercury-venus",
      "venus-saturn",
    ]);
  });
});

describe("暫時關係（Tatkalika）", () => {
  it("第 2、3、4、10、11、12 座是友，第 1、5、6、7、8、9 座是敵", () => {
    expect(TEMPORAL_FRIEND_PLACES).toEqual([2, 3, 4, 10, 11, 12]);
    for (let place = 1; place <= 12; place++) {
      const expected = [2, 3, 4, 10, 11, 12].includes(place) ? "friend" : "enemy";
      expect(temporalRelation(0, place - 1)).toBe(expected);
      expect(temporalRelation(7, (7 + place - 1) % 12)).toBe(expected);
    }
  });

  it("同星座（第 1 座）是暫時敵", () => {
    expect(placeFrom(11, 11)).toBe(1);
    expect(temporalRelation(11, 11)).toBe("enemy");
  });

  it("一定對稱：甲看乙與乙看甲的暫時關係相同", () => {
    for (let a = 0; a < 12; a++) {
      for (let b = 0; b < 12; b++) {
        expect(temporalRelation(a, b)).toBe(temporalRelation(b, a));
      }
    }
  });
});

describe("複合關係五級", () => {
  it("六種組合", () => {
    expect(compoundRelation("friend", "friend")).toBe("great_friend");
    expect(compoundRelation("neutral", "friend")).toBe("friend");
    expect(compoundRelation("enemy", "friend")).toBe("neutral");
    expect(compoundRelation("friend", "enemy")).toBe("neutral");
    expect(compoundRelation("neutral", "enemy")).toBe("enemy");
    expect(compoundRelation("enemy", "enemy")).toBe("great_enemy");
  });

  it("虛構盤的整張表（手算）", () => {
    // 手算過程（位置：太陽牡羊 0、月亮金牛 1、火星摩羯 9、水星雙魚 11、木星巨蟹 3、金星雙魚 11、土星天秤 6）
    // 以太陽為例：月亮在第 2 座、火星第 10、水星第 12、木星第 4、金星第 12 → 暫時友；土星第 7 → 暫時敵。
    //   自然：月亮友、火星友、水星中立、木星友、金星敵、土星敵
    //   複合：月亮至友、火星至友、水星友、木星至友、金星中立、土星至敵
    const GF: CompoundRelation = "great_friend";
    const F: CompoundRelation = "friend";
    const N: CompoundRelation = "neutral";
    const E: CompoundRelation = "enemy";
    const GE: CompoundRelation = "great_enemy";
    //                                        日   月   火   水   木   金   土
    const expected: Record<SevenId, (CompoundRelation | null)[]> = {
      sun: /*     */ [null, GF, GF, F, GF, N, GE],
      moon: /*    */ [GF, null, E, GF, F, F, E],
      mars: /*    */ [GF, N, null, N, N, F, F],
      mercury: /* */ [GF, N, F, null, E, N, E],
      jupiter: /* */ [GF, GF, N, GE, null, GE, F],
      venus: /*   */ [N, N, F, N, E, null, N],
      saturn: /*  */ [GE, GE, N, N, F, N, null],
    };
    const result = computeFriendship(SAMPLE);
    SEVEN_IDS.forEach((of, i) => {
      expect(result.rows[i].map((cell) => cell?.compound ?? null)).toEqual(expected[of]);
    });
  });

  it("虛構盤的暫時關係與座數（手算）", () => {
    const result = computeFriendship(SAMPLE);
    const places = (of: SevenId) => result.rows[SEVEN_IDS.indexOf(of)].map((cell) => cell?.place ?? null);
    expect(places("sun")).toEqual([null, 2, 10, 12, 4, 12, 7]);
    expect(places("saturn")).toEqual([7, 8, 4, 6, 10, 6, null]);
    const temporal = (of: SevenId) => result.rows[SEVEN_IDS.indexOf(of)].map((cell) => cell?.temporal ?? null);
    expect(temporal("mercury")).toEqual(["friend", "friend", "friend", null, "enemy", "enemy", "enemy"]);
  });
});

describe("從命盤取位置", () => {
  it("只用七曜的星座；沒有上升也算得出來", () => {
    const grahas = (["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const).map((id) => ({
      id,
      rashi: id === "rahu" ? 2 : id === "ketu" ? 8 : SAMPLE[id],
    }));
    const chart = { lagna: null, grahas } as unknown as ChartFacts;
    expect(friendshipOf(chart)).toEqual(computeFriendship(SAMPLE));
  });
});
