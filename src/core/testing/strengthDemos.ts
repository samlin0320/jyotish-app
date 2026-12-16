// SPDX-License-Identifier: AGPL-3.0-only
// 力量類計算的測試資料：參考站三筆公開示範盤（2000-03-01 16:30、1997-09-17 08:30、1990-04-20 08:30，台北）
// 的恆星黃經，取到小數四位。只給測試用。
import type { SevenId } from "../jyotish/shadbala";

export interface StrengthDemo {
  ascendant: number;
  longitudes: Record<SevenId, number>;
  rahu: number;
}

export const DEMO_2000: StrengthDemo = {
  ascendant: 118.9756,
  longitudes: { sun: 317.2078, moon: 261.8037, mars: 350.008, mercury: 317.7765, jupiter: 8.8837, venus: 291.1564, saturn: 18.5803 },
  rahu: 99.3665,
};

export const DEMO_1997: StrengthDemo = {
  ascendant: 187.6944,
  longitudes: { sun: 150.3381, moon: 333.6967, mars: 207.9778, mercury: 132.4644, jupiter: 289.0005, venus: 191.8887, saturn: 354.8256 },
  rahu: 145.9283,
};

export const DEMO_1990: StrengthDemo = {
  ascendant: 55.5839,
  longitudes: { sun: 5.952, moon: 296.5241, mars: 305.6006, mercury: 23.278, jupiter: 71.4732, venus: 320.6845, saturn: 271.4314 },
  rahu: 289.4821,
};
