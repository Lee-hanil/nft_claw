import type { TraitRarity } from "@/lib/dna/traits";

/**
 * 특성 희귀도는 별 개수(★1~★5)로만 보여 준다.
 * 펭귄 등급(일반·레어·전설)과 낱말도 색도 겹치지 않게, 등급 색은 쓰지 않는다.
 * (src/lib/dna/traits.ts의 TRAIT_RARITY_LABEL은 컨트랙트 표 생성에 쓰여 그대로 둔다)
 */
export const TRAIT_STARS: Record<TraitRarity, 1 | 2 | 3 | 4 | 5> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};

export const traitStarText = (r: TraitRarity) => `★${TRAIT_STARS[r]}`;
export const traitStarLabel = (r: TraitRarity) =>
  `희귀도 별 ${TRAIT_STARS[r]}개`;
