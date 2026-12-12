// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { formatOffset } from "./format";

describe("formatOffset", () => {
  it("整點與半點時區", () => {
    expect(formatOffset(480)).toBe("UTC+8");
    expect(formatOffset(330)).toBe("UTC+5:30");
    expect(formatOffset(-210)).toBe("UTC−3:30");
    expect(formatOffset(0)).toBe("UTC+0");
  });

  it("帶小數的分鐘先四捨五入，不會出現 60 分", () => {
    expect(formatOffset(479.6)).toBe("UTC+8");
    expect(formatOffset(-479.6)).toBe("UTC−8");
    expect(formatOffset(486.1)).toBe("UTC+8:06");
    expect(formatOffset(-0.3)).toBe("UTC+0");
  });
});
