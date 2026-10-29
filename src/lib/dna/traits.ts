/**
 * 펭귄 특성 테이블 (데이터만, 그림은 components/penguin 에서 그린다).
 *
 * weight = [일반 풀, 레어 풀, 전설 풀]. 각 부위에서 풀마다 합이 정확히 100이어야 한다.
 * 유전자 값(00~99)을 누적 가중치 구간에 넣어 특성을 고른다 → decode.ts
 * Solidity로 옮길 때는 이 표를 uint8[3] 배열 상수로 그대로 옮기면 된다.
 */

export type TraitRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export interface TraitVariant {
  id: string;
  name: string;
  rarity: TraitRarity;
  weight: readonly [number, number, number];
}

export interface TraitPart {
  key: TraitKey;
  label: string;
  variants: readonly TraitVariant[];
}

/** DNA 유전자 순서 = 이 배열 순서 (앞 2자리가 body) */
export const TRAIT_KEYS = ["body", "belly", "eyes", "beak", "hat", "neck", "hand", "background"] as const;
export type TraitKey = (typeof TRAIT_KEYS)[number];

export const TRAIT_RARITY_LABEL: Record<TraitRarity, string> = {
  common: "흔함",
  uncommon: "보통",
  rare: "희귀",
  epic: "영웅",
  legendary: "전설",
};

const v = (id: string, name: string, rarity: TraitRarity, c: number, r: number, l: number): TraitVariant => ({
  id,
  name,
  rarity,
  weight: [c, r, l],
});

export const TRAIT_PARTS: readonly TraitPart[] = [
  {
    key: "body",
    label: "몸 색",
    variants: [
      v("navy", "남색", "common", 30, 10, 0),
      v("charcoal", "먹색", "common", 25, 10, 0),
      v("sky", "하늘색", "common", 15, 10, 0),
      v("mint", "민트", "uncommon", 10, 12, 0),
      v("peach", "복숭아", "uncommon", 10, 12, 0),
      v("berry", "베리", "rare", 5, 15, 5),
      v("matcha", "말차", "rare", 4, 13, 5),
      v("cosmic", "밤하늘", "epic", 1, 10, 15),
      v("ice", "얼음", "epic", 0, 8, 15),
      v("gold", "황금 몸", "legendary", 0, 0, 60),
    ],
  },
  {
    key: "belly",
    label: "배 무늬",
    variants: [
      v("plain", "흰 배", "common", 35, 15, 5),
      v("heart", "하트", "common", 15, 10, 5),
      v("stripes", "줄무늬", "common", 15, 12, 5),
      v("dots", "물방울", "common", 15, 12, 5),
      v("star", "별", "uncommon", 10, 15, 5),
      v("buttons", "단추", "uncommon", 8, 14, 5),
      v("moon", "초승달", "rare", 2, 12, 10),
      v("bolt", "번개", "epic", 0, 10, 15),
      v("sun", "태양 문장", "legendary", 0, 0, 45),
    ],
  },
  {
    key: "eyes",
    label: "눈",
    variants: [
      v("dot", "동글 눈", "common", 30, 10, 5),
      v("happy", "웃는 눈", "common", 20, 10, 5),
      v("sleepy", "졸린 눈", "common", 15, 10, 5),
      v("wink", "윙크", "uncommon", 10, 12, 5),
      v("sparkle", "반짝 눈", "uncommon", 10, 12, 5),
      v("big", "왕눈", "uncommon", 8, 12, 5),
      v("glasses", "동그란 안경", "rare", 5, 14, 10),
      v("shades", "선글라스", "rare", 2, 10, 10),
      v("hearts", "하트 눈", "epic", 0, 10, 15),
      v("stars", "별빛 눈", "legendary", 0, 0, 35),
    ],
  },
  {
    key: "beak",
    label: "부리",
    variants: [
      v("orange", "주황 부리", "common", 40, 15, 5),
      v("yellow", "노랑 부리", "common", 25, 15, 5),
      v("pink", "분홍 부리", "uncommon", 15, 15, 5),
      v("open", "활짝 웃음", "uncommon", 10, 15, 10),
      v("tongue", "메롱", "rare", 7, 15, 10),
      v("whistle", "휘파람", "rare", 3, 15, 10),
      v("mustache", "콧수염", "epic", 0, 10, 15),
      v("golden", "황금 부리", "legendary", 0, 0, 40),
    ],
  },
  {
    key: "hat",
    label: "모자",
    variants: [
      v("none", "없음", "common", 35, 5, 0),
      v("beanie", "털모자", "common", 20, 10, 0),
      v("cap", "야구모자", "common", 15, 10, 0),
      v("bow", "리본", "uncommon", 10, 10, 0),
      v("sprout", "새싹", "uncommon", 8, 12, 0),
      v("headphones", "헤드폰", "rare", 5, 13, 0),
      v("party", "고깔모자", "rare", 4, 15, 0),
      v("pirate", "해적모자", "rare", 2, 13, 0),
      v("halo", "천사 링", "epic", 1, 12, 0),
      v("crown", "왕관", "legendary", 0, 0, 100),
    ],
  },
  {
    key: "neck",
    label: "목 장식",
    variants: [
      v("none", "없음", "common", 35, 5, 0),
      v("scarf", "목도리", "common", 20, 12, 0),
      v("bowtie", "나비넥타이", "common", 15, 12, 5),
      v("bell", "방울", "uncommon", 12, 12, 5),
      v("bandana", "반다나", "uncommon", 8, 12, 5),
      v("tie", "넥타이", "uncommon", 5, 12, 5),
      v("pearls", "진주 목걸이", "rare", 3, 15, 10),
      v("medal", "메달", "epic", 2, 20, 15),
      v("cape", "왕실 망토", "legendary", 0, 0, 55),
    ],
  },
  {
    key: "hand",
    label: "손 소품",
    variants: [
      v("none", "없음", "common", 30, 5, 0),
      v("fish", "생선", "common", 20, 10, 0),
      v("icecream", "아이스크림", "common", 15, 10, 5),
      v("balloon", "풍선", "uncommon", 10, 10, 5),
      v("lollipop", "막대사탕", "uncommon", 10, 10, 5),
      v("flower", "꽃", "uncommon", 7, 12, 5),
      v("mug", "코코아", "rare", 4, 13, 5),
      v("gamepad", "게임패드", "rare", 2, 15, 5),
      v("wand", "별 지팡이", "epic", 2, 15, 15),
      v("scepter", "황금 홀", "legendary", 0, 0, 55),
    ],
  },
  {
    key: "background",
    label: "배경",
    variants: [
      v("cream", "크림", "common", 30, 5, 0),
      v("mint", "민트", "common", 20, 10, 0),
      v("sky", "하늘", "common", 20, 10, 0),
      v("peach", "복숭아", "uncommon", 15, 10, 0),
      v("snow", "눈 오는 날", "uncommon", 8, 15, 5),
      v("iceberg", "빙산", "rare", 5, 15, 5),
      v("night", "별밤", "rare", 2, 15, 10),
      v("aurora", "오로라", "epic", 0, 20, 20),
      v("aura", "황금 오라", "legendary", 0, 0, 60),
    ],
  },
];

/** 표가 규칙(풀마다 합 100)을 지키는지 검사. 개발 중 표를 고칠 때 확인용 */
export function validateTraitTables(): string[] {
  const errors: string[] = [];
  for (const part of TRAIT_PARTS) {
    for (let tier = 0; tier < 3; tier++) {
      const sum = part.variants.reduce((s, x) => s + x.weight[tier], 0);
      if (sum !== 100) errors.push(`${part.key} tier ${tier}: 합 ${sum}`);
    }
  }
  return errors;
}
