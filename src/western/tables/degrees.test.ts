// SPDX-License-Identifier: AGPL-3.0-only
// 緊要度數與曜升度數的單元測試。度數都是直接給的虛構數值，不牽涉任何真實出生資料。
import { describe, expect, it } from "vitest";
import {
  CRITICAL_DEGREES,
  SIGN_EXALTATION_DEGREE,
  criticalDegreeAt,
  exaltationDegreeAt,
  modalityOf,
  sameWholeDegree,
  specialDegreeRows,
} from "./degrees";

/** 星座索引 × 30 加上星座內度數 */
const at = (sign: number, degree: number) => sign * 30 + degree;

describe("星座的三分類", () => {
  it("啟動、固定、變動各四個星座", () => {
    expect([0, 3, 6, 9].map(modalityOf)).toEqual([0, 0, 0, 0]);
    expect([1, 4, 7, 10].map(modalityOf)).toEqual([1, 1, 1, 1]);
    expect([2, 5, 8, 11].map(modalityOf)).toEqual([2, 2, 2, 2]);
  });

  it("三組緊要度數彼此沒有重複的數字", () => {
    const all = [...CRITICAL_DEGREES[0], ...CRITICAL_DEGREES[1], ...CRITICAL_DEGREES[2]];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("緊要度數", () => {
  it("啟動星座的 0、13、26 度算緊要度數", () => {
    expect(criticalDegreeAt(at(0, 13.8636))).toEqual({ modality: 0, degree: 13 });
    expect(criticalDegreeAt(at(3, 0.5))).toEqual({ modality: 0, degree: 0 });
    expect(criticalDegreeAt(at(9, 26.99))).toEqual({ modality: 0, degree: 26 });
  });

  it("固定星座是 9、21 度，變動星座是 4、17 度", () => {
    expect(criticalDegreeAt(at(1, 9.2))).toEqual({ modality: 1, degree: 9 });
    expect(criticalDegreeAt(at(10, 21.9))).toEqual({ modality: 1, degree: 21 });
    expect(criticalDegreeAt(at(2, 4.01))).toEqual({ modality: 2, degree: 4 });
    expect(criticalDegreeAt(at(11, 17.5))).toEqual({ modality: 2, degree: 17 });
  });

  it("同一個數字在別種星座不算", () => {
    // 13 度只對啟動星座有效
    expect(criticalDegreeAt(at(1, 13.5))).toBeNull();
    expect(criticalDegreeAt(at(2, 13.5))).toBeNull();
    // 9 度只對固定星座有效
    expect(criticalDegreeAt(at(0, 9.5))).toBeNull();
    // 整數度不同就不算：14°00′ 不是 13 度
    expect(criticalDegreeAt(at(0, 14))).toBeNull();
    expect(criticalDegreeAt(at(0, 12.999))).toBeNull();
  });
});

describe("星座的曜升度數", () => {
  it("只有九個星座有曜升度數", () => {
    const withDegree = SIGN_EXALTATION_DEGREE.filter((d) => d !== null);
    expect(withDegree).toHaveLength(9);
    // 獅子、天蠍、水瓶沒有
    expect(SIGN_EXALTATION_DEGREE[4]).toBeNull();
    expect(SIGN_EXALTATION_DEGREE[7]).toBeNull();
    expect(SIGN_EXALTATION_DEGREE[10]).toBeNull();
  });

  it("落在曜升度數一度之內才算，差距帶正負號", () => {
    const hit = exaltationDegreeAt(at(1, 2.7392));
    expect(hit).not.toBeNull();
    expect(hit!.id).toBe("moon");
    expect(hit!.degree).toBe(3);
    expect(hit!.delta).toBeCloseTo(-0.2608, 4);

    const after = exaltationDegreeAt(at(0, 19.5));
    expect(after!.id).toBe("sun");
    expect(after!.delta).toBeCloseTo(0.5, 6);
  });

  it("超出容許度或星座沒有曜升度數時回傳 null", () => {
    expect(exaltationDegreeAt(at(1, 4.5))).toBeNull();
    expect(exaltationDegreeAt(at(4, 19))).toBeNull();
    // 容許度可以放寬
    expect(exaltationDegreeAt(at(1, 4.5), 2)).not.toBeNull();
  });
});

describe("同度與特殊度數清單", () => {
  it("同度看的是各自星座裡的整數度", () => {
    expect(sameWholeDegree(at(11, 11.0634), at(11, 11.632))).toBe(true);
    expect(sameWholeDegree(at(1, 12.4359), at(8, 12.845))).toBe(true);
    expect(sameWholeDegree(at(1, 12.9), at(8, 13.1))).toBe(false);
  });

  it("只列出有命中的點", () => {
    const rows = specialDegreeRows([
      { id: "mars", longitude: at(0, 13.8636) },
      { id: "jupiter", longitude: at(1, 2.7392) },
      { id: "venus", longitude: at(4, 11) },
    ]);
    expect(rows.map((r) => r.id)).toEqual(["mars", "jupiter"]);
    expect(rows[0].critical).not.toBeNull();
    expect(rows[0].exaltation).toBeNull();
    expect(rows[1].critical).toBeNull();
    expect(rows[1].exaltation!.degree).toBe(3);
  });
});
