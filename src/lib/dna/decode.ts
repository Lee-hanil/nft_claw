/**
 * DNA → 특성 변환. 순수 함수, 정수 연산만 사용 (Solidity 이식용).
 *
 * DNA는 16자리 십진수 (앞자리 0 허용, JS에선 2^53을 넘으므로 문자열로 다룬다).
 * i번째 유전자 = DNA의 (2i, 2i+1)번째 자리 = Solidity에서 (dna / 10**(14 - 2*i)) % 100
 *
 * Solidity 예시:
 *   function geneAt(uint256 dna, uint8 i) pure returns (uint8) {
 *       return uint8((dna / 10 ** (14 - 2 * i)) % 100);
 *   }
 *   function pick(uint8 gene, uint8[] memory weights) pure returns (uint8 idx) {
 *       uint16 acc;
 *       for (idx = 0; idx < weights.length; idx++) {
 *           acc += weights[idx];
 *           if (gene < acc) return idx;
 *       }
 *   }
 */
import type { Rarity } from "@/lib/gacha/types";
import { TRAIT_KEYS, TRAIT_PARTS, type TraitKey, type TraitVariant } from "./traits";

export const DNA_DIGITS = 16;

export type PenguinTraits = Record<TraitKey, TraitVariant>;

/** 뽑기 등급 → 특성 풀 번호 */
export const GRADE_TIER: Record<Rarity, 0 | 1 | 2> = { common: 0, rare: 1, legendary: 2 };

export const isValidDna = (dna: string) => /^\d{16}$/.test(dna);

export function geneAt(dna: string, i: number): number {
  return Number(dna.slice(i * 2, i * 2 + 2));
}

/** 유전자 값(0~99)을 누적 가중치 구간에 넣어 특성 인덱스를 고른다 */
export function pickVariant(gene: number, variants: readonly TraitVariant[], tier: number): number {
  let acc = 0;
  for (let idx = 0; idx < variants.length; idx++) {
    acc += variants[idx].weight[tier];
    if (gene < acc) return idx;
  }
  return variants.length - 1; // 표가 올바르면 도달하지 않음
}

/** DNA + 등급 → 부위별 특성 */
export function decodeDna(dna: string, grade: Rarity): PenguinTraits {
  const tier = GRADE_TIER[grade];
  const out = {} as PenguinTraits;
  TRAIT_PARTS.forEach((part, i) => {
    out[part.key] = part.variants[pickVariant(geneAt(dna, i), part.variants, tier)];
  });
  return out;
}

/** 부위별 특성 인덱스만 (컨트랙트에 저장/이벤트로 낼 때 쓰는 형태) */
export function decodeDnaIndexes(dna: string, grade: Rarity): number[] {
  const tier = GRADE_TIER[grade];
  return TRAIT_PARTS.map((part, i) => pickVariant(geneAt(dna, i), part.variants, tier));
}

const ADJ = [
  "말랑한", "뒤뚱대는", "졸린", "용감한", "수줍은", "배고픈", "반짝이는", "동글동글",
  "느긋한", "씩씩한", "엉뚱한", "포근한", "새침한", "시원한", "꼬마", "행복한",
];
const LEGEND_ADJ = ["위대한", "황금빛", "찬란한", "고귀한"];
const NOUN = [
  "펭펭", "뽀글이", "콩이", "몽실이", "얼음이", "눈송이", "뒤뚱이", "찹쌀이",
  "두부", "호떡", "꾹꾹이", "쿠키", "단추", "솜뭉치", "파도", "모찌",
];

/** 이름도 DNA에서 결정 (짝수 번째 유전자 합 → 형용사, 홀수 번째 합 → 이름) */
export function penguinName(dna: string, grade: Rarity): string {
  let even = 0;
  let odd = 0;
  for (let i = 0; i < TRAIT_KEYS.length; i++) {
    if (i % 2 === 0) even += geneAt(dna, i);
    else odd += geneAt(dna, i);
  }
  const adj = grade === "legendary" ? LEGEND_ADJ[even % LEGEND_ADJ.length] : ADJ[even % ADJ.length];
  return `${adj} ${NOUN[odd % NOUN.length]}`;
}

/** 보기용: 0412 9938 0715 6620 */
export const formatDna = (dna: string) => dna.replace(/(\d{4})(?=\d)/g, "$1 ");
