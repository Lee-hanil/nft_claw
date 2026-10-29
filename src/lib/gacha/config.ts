import type { Rarity, Rates } from "./types";

export const NORMAL_RATES: Rates = {
  catchRate: 0.3,
  rarity: { common: 0.899, rare: 0.1, legendary: 0.001 },
  pityLimit: 200,
};

/** ?debug=1 일 때 쓰는 개발자 모드 확률 */
export const DEBUG_RATES: Rates = {
  catchRate: 0.9,
  rarity: { common: 0.4, rare: 0.4, legendary: 0.2 },
  pityLimit: 200,
};

/** 실패했을 때 어느 지점에서 떨어지는지의 비중 */
export const FAIL_STAGE_WEIGHTS = { slip: 0.45, lift: 0.3, carry: 0.25 } as const;

export const getRates = (debug: boolean): Rates => (debug ? DEBUG_RATES : NORMAL_RATES);

export const RARITY_LABEL: Record<Rarity, string> = {
  common: "일반",
  rare: "레어",
  legendary: "전설",
};
