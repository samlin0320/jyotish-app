// SPDX-License-Identifier: AGPL-3.0-only
// Ishta Phala／Kashta Phala 與 Rashmi：由 Uchcha Bala（U）與 Cheshta Bala（C）算出的吉凶成果。純函式。
//
// 規則：
//   - 平方根法（B. V. Raman《Graha and Bhava Balas》）：Ishta = √(U × C)，Kashta = √((60 − U) × (60 − C))。
//   - Rashmi（換成 1 到 7 的規範值）：Uchcha Rashmi = U ÷ 10 + 1、Cheshta Rashmi = C ÷ 10 + 1，
//     各在 1 到 7 之間；Subha Rashmi 是兩者的平均，Asubha Rashmi = 8 − Subha Rashmi。
//   - 算術平均法（Parasara）：Ishta = (U + C) ÷ 2，Kashta = 60 − Ishta。
// U 與 C 直接取 Shadbala 的中間值（shadbala.ts 的 sthana.uchcha 與 cheshta），這裡不重算。
// 「Rashmi = Bala ÷ 10 + 1」與算術平均法的欄位是由參考站的畫面歸納的：用 2000-03-01 示範盤歸納，
// 另外兩筆示範盤（1997-09-17、1990-04-20）驗證，以參考站列出的 U、C 為輸入時各欄都相符。
import { SEVEN } from "../constants";
import type { SevenId, ShadbalaResult } from "./shadbala";

const SEVEN_IDS = SEVEN as SevenId[];
const FULL_BALA = 60;

export interface IshtaKashta {
  uchcha: number;
  cheshta: number;
  ishta: number;
  kashta: number;
  uchchaRashmi: number;
  cheshtaRashmi: number;
  subhaRashmi: number;
  asubhaRashmi: number;
  parasaraIshta: number;
  parasaraKashta: number;
}

const clampBala = (value: number): number => Math.max(0, Math.min(FULL_BALA, value));

/** 由一顆星的 Uchcha Bala 與 Cheshta Bala（皆為 0 到 60 Virupa）算出 Ishta、Kashta 與 Rashmi */
export function ishtaKashta(uchchaBala: number, cheshtaBala: number): IshtaKashta {
  const uchcha = clampBala(uchchaBala);
  const cheshta = clampBala(cheshtaBala);
  const uchchaRashmi = uchcha / 10 + 1;
  const cheshtaRashmi = cheshta / 10 + 1;
  const subhaRashmi = (uchchaRashmi + cheshtaRashmi) / 2;
  const parasaraIshta = (uchcha + cheshta) / 2;
  return {
    uchcha,
    cheshta,
    ishta: Math.sqrt(uchcha * cheshta),
    kashta: Math.sqrt((FULL_BALA - uchcha) * (FULL_BALA - cheshta)),
    uchchaRashmi,
    cheshtaRashmi,
    subhaRashmi,
    asubhaRashmi: 8 - subhaRashmi,
    parasaraIshta,
    parasaraKashta: FULL_BALA - parasaraIshta,
  };
}

/** 七曜的 Ishta／Kashta：U、C 取自已算好的 Shadbala（日、月的 C 是 Shadbala 明細裡僅供參考的那個值） */
export function ishtaKashtaOf(shadbala: Pick<ShadbalaResult, "planets">): Record<SevenId, IshtaKashta> {
  return Object.fromEntries(
    SEVEN_IDS.map((id) => [id, ishtaKashta(shadbala.planets[id].sthana.uchcha, shadbala.planets[id].cheshta)]),
  ) as Record<SevenId, IshtaKashta>;
}
