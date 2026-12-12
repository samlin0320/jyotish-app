// SPDX-License-Identifier: AGPL-3.0-only
// 凶星凶宮用的中文名稱（繁體中文、台灣用語）。
import type { MaleficTag } from "@/western/eventFilters";
import { MALEFIC_HOUSES, type MaleficReason } from "@/western/malefic";
import { HOUSE_SYSTEM_SHORT, POINT_ZH, SIGN_ZH } from "@/western/names";

export const MALEFIC_TAG_ZH: Record<MaleficTag, string> = {
  natalMalefic: "本命凶星",
  chartRuler: "命主星",
  houseRuler: "凶宮主星",
  natalHouse: "本命星落凶宮",
  movingHouse: "行運入凶宮",
  movingMalefic: "行運凶星",
};

/** 篩選選單裡每一項的補充說明 */
export const MALEFIC_TAG_HINT_ZH: Record<MaleficTag, string> = {
  natalMalefic: "本命星是這張盤判定的凶星",
  chartRuler: "本命星是第一宮的宮主星",
  houseRuler: "本命星是第 3、6、8、12 宮的宮主星",
  natalHouse: "本命星落在第 3、6、8、12 宮",
  movingHouse: "成立時行運星走在本命第 3、6、8、12 宮",
  movingMalefic: "行運星是火星、土星、天王星、海王星或冥王星",
};

/**
 * 凶宮的別名與順序：3宮(死亡順序1)、6宮 疾病宮(死亡順序2)、8宮 危險宮(死亡順序3)、12宮 因果宮(死亡順序4)。
 * 第 3 宮沒有別名。
 */
export const MALEFIC_HOUSE_NOTE: Readonly<Record<number, { alias: string | null; order: number }>> = {
  3: { alias: null, order: 1 },
  6: { alias: "疾病宮", order: 2 },
  8: { alias: "危險宮", order: 3 },
  12: { alias: "因果宮", order: 4 },
};

/** 凶宮的補充文字，例如「疾病宮(死亡順序2)」「(死亡順序1)」；不是凶宮時是空字串 */
export function houseNoteZh(house: number): string {
  const note = MALEFIC_HOUSE_NOTE[house];
  if (!note) return "";
  return `${note.alias ?? ""}(死亡順序${note.order})`;
}

/** 行事曆與選單用的宮位寫法，例如「6宮 疾病宮(死亡順序2)」「3宮(死亡順序1)」「5宮」 */
export function houseTitleZh(house: number): string {
  const note = MALEFIC_HOUSE_NOTE[house];
  if (!note) return `${house}宮`;
  return `${house}宮${note.alias ? ` ${note.alias}` : ""}(死亡順序${note.order})`;
}

/** 把一顆星成立的理由寫成一句話 */
export function reasonsZh(reasons: MaleficReason[]): string {
  const parts: string[] = [];
  for (const r of reasons) {
    switch (r.kind) {
      case "eighthRuler":
        parts.push(`八宮主（整宮制第八宮是${SIGN_ZH[r.sign]}）`);
        break;
      case "inEighth":
        parts.push(`落在第八宮（${HOUSE_SYSTEM_SHORT[r.system]}）`);
        break;
      case "besideRuler":
        parts.push(`和八宮主${POINT_ZH[r.ruler]}同在${SIGN_ZH[r.sign]}`);
        break;
      case "detriment":
        parts.push(`在${SIGN_ZH[r.sign]}落陷`);
        break;
      case "fall":
        parts.push(`在${SIGN_ZH[r.sign]}入弱`);
        break;
    }
  }
  return parts.join("；");
}

/**
 * 一顆星當宮主星的身分，只列命主星與凶宮：例如「命主星、6宮主」。
 * 沒有這些身分時回傳空字串。
 */
export function rolesZh(rules: number[]): string {
  const parts: string[] = [];
  if (rules.includes(1)) parts.push("命主星");
  for (const h of MALEFIC_HOUSES) {
    if (rules.includes(h)) parts.push(`${h}宮主`);
  }
  return parts.join("、");
}
