// SPDX-License-Identifier: AGPL-3.0-only
// Yogi 星、Avayogi 星、Duplicate Yogi 的手算案例。
import { describe, expect, it } from "vitest";
import { yogiGrahas } from "./derivedPoints";

describe("yogiGrahas", () => {
  it("Yogi 點在水瓶 12°：Shatabhisha 的宿主 Rahu，星座主星土星", () => {
    // 312° 落在第 24 宿 Shatabhisha（306°40′ 到 320°）；139° 落在第 11 宿 Purva Phalguni（金星）
    expect(yogiGrahas(312, 139)).toEqual({ yogi: "rahu", avayogi: "venus", duplicateYogi: "saturn" });
  });

  it("Yogi 點在天蠍：Duplicate Yogi 用七曜主星火星", () => {
    // 217° 落在第 17 宿 Anuradha（土星）；44° 落在第 4 宿 Rohini（月亮）
    expect(yogiGrahas(217, 44)).toEqual({ yogi: "saturn", avayogi: "moon", duplicateYogi: "mars" });
  });

  it("黃經超出 0 到 360 時先化回來", () => {
    expect(yogiGrahas(312 + 360, 139 - 360)).toEqual(yogiGrahas(312, 139));
  });

  it("Yogi 點剛好在星宿的起點：算下一宿", () => {
    // 13°20′ 是第 2 宿 Bharani（金星）的起點，仍在牡羊（火星）
    expect(yogiGrahas(13 + 20 / 60 + 1e-9, 0)).toMatchObject({ yogi: "venus", avayogi: "ketu", duplicateYogi: "mars" });
  });
});
