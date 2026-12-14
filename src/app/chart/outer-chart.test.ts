// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { birthZonedToUtc, parseLocalDateTime, zonedToUtc } from "@/core/time";
import { momentProfile } from "./outer-chart";

describe("momentProfile", () => {
  // 虛構的時刻與地點
  const utc = Date.UTC(2031, 4, 6, 3, 30, 15);

  it("把一個時刻換成當地的日期時間，換回去是同一個時刻", () => {
    const profile = momentProfile(utc, "Asia/Tokyo", 35, 139, "虛構地點", "行運");
    expect(profile.birth.localDateTime).toBe("2031-05-06T12:30:15");
    expect(profile.birth.timePrecision).toBe("exact");
    expect(zonedToUtc(parseLocalDateTime(profile.birth.localDateTime), profile.birth.tzId).utc).toBe(utc);
  });

  it("日光節約時間結束那一小時的前後兩次，都換回原本的時刻", () => {
    // 紐約 2031-11-02 01:30 出現兩次：05:30Z（日光節約時間）與 06:30Z（標準時間）
    for (const moment of [Date.UTC(2031, 10, 2, 5, 30), Date.UTC(2031, 10, 2, 6, 30)]) {
      const { birth } = momentProfile(moment, "America/New_York", 40, -74, "虛構地點", "行運");
      expect(birth.localDateTime).toBe("2031-11-02T01:30:00");
      expect(birthZonedToUtc(parseLocalDateTime(birth.localDateTime), birth.tzId, birth.ignoreDst === true).utc).toBe(moment);
    }
  });

  it("帶上地點與名稱，代號隨時刻與地點而變", () => {
    const a = momentProfile(utc, "Asia/Tokyo", 35, 139, "虛構地點", "行運");
    const b = momentProfile(utc + 60_000, "Asia/Tokyo", 35, 139, "虛構地點", "行運");
    expect(a.label).toBe("行運");
    expect(a.placeName).toBe("虛構地點");
    expect(a.birth.latitude).toBe(35);
    expect(a.birth.longitude).toBe(139);
    expect(a.id).not.toBe(b.id);
  });
});
