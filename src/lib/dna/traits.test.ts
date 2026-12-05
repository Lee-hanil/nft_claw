import { describe, expect, it } from "vitest";
import { seeded } from "@/test/helpers";
import { decodeDna, GRADE_TIER, pickVariant } from "./decode";
import { generateDna } from "./generate";
import { TRAIT_KEYS, TRAIT_PARTS, validateTraitTables } from "./traits";

const TIERS = [0, 1, 2] as const;

describe("특성 표", () => {
  it("부위마다 풀별 가중치 합이 정확히 100", () => {
    expect(validateTraitTables()).toEqual([]);
  });

  it("부위 순서가 DNA 유전자 순서와 같다", () => {
    expect(TRAIT_PARTS.map((p) => p.key)).toEqual([...TRAIT_KEYS]);
  });

  it("가중치는 0 이상의 정수 (Solidity uint8로 옮길 수 있게)", () => {
    for (const part of TRAIT_PARTS)
      for (const v of part.variants) for (const w of v.weight) expect(Number.isInteger(w) && w >= 0 && w <= 100).toBe(true);
  });

  it("부위 안에서 특성 id가 겹치지 않는다", () => {
    for (const part of TRAIT_PARTS) {
      const ids = part.variants.map((v) => v.id);
      expect(new Set(ids).size, part.key).toBe(ids.length);
    }
  });

  it("모든 특성은 적어도 한 풀에서 나온다 (도감을 채울 수 있다)", () => {
    for (const part of TRAIT_PARTS)
      for (const v of part.variants) expect(v.weight.some((w) => w > 0), `${part.key}.${v.id}`).toBe(true);
  });

  it("전설 희귀도 특성은 전설 풀에서만 나온다", () => {
    for (const part of TRAIT_PARTS)
      for (const v of part.variants.filter((x) => x.rarity === "legendary"))
        expect([v.weight[0], v.weight[1]], `${part.key}.${v.id}`).toEqual([0, 0]);
  });
});

describe("유전자 → 특성", () => {
  it("유전자 00~99 전체를 넣으면 특성별 개수가 가중치와 정확히 같다", () => {
    for (const part of TRAIT_PARTS)
      for (const tier of TIERS) {
        const counts = part.variants.map(() => 0);
        for (let gene = 0; gene < 100; gene++) counts[pickVariant(gene, part.variants, tier)]++;
        expect(counts, `${part.key} tier ${tier}`).toEqual(part.variants.map((v) => v.weight[tier]));
      }
  });

  it("몬테카를로: 무작위 DNA의 특성 분포가 가중치를 따른다", () => {
    const rng = seeded(7);
    const N = 100_000;
    for (const grade of ["common", "rare", "legendary"] as const) {
      const tier = GRADE_TIER[grade];
      const counts = new Map<string, number>();
      for (let i = 0; i < N; i++) {
        const t = decodeDna(generateDna(rng), grade);
        for (const part of TRAIT_PARTS) {
          const k = `${part.key}.${t[part.key].id}`;
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
      }
      for (const part of TRAIT_PARTS)
        for (const v of part.variants) {
          const p = v.weight[tier] / 100;
          const got = (counts.get(`${part.key}.${v.id}`) ?? 0) / N;
          const tol = 5 * Math.sqrt((p * (1 - p)) / N);
          expect(Math.abs(got - p), `${grade} ${part.key}.${v.id}`).toBeLessThanOrEqual(tol);
        }
    }
  });
});

describe("generateDna", () => {
  it("항상 16자리 숫자", () => {
    const rng = seeded(1);
    for (let i = 0; i < 1000; i++) expect(generateDna(rng)).toMatch(/^\d{16}$/);
  });

  it("몬테카를로: 자리별 유전자 값(00~99)이 고르게 나온다 (카이제곱)", () => {
    const rng = seeded(2);
    const N = 200_000;
    const counts = TRAIT_KEYS.map(() => new Array<number>(100).fill(0));
    for (let i = 0; i < N; i++) {
      const dna = generateDna(rng);
      for (let g = 0; g < TRAIT_KEYS.length; g++) counts[g][Number(dna.slice(g * 2, g * 2 + 2))]++;
    }
    const expected = N / 100;
    for (const c of counts) {
      const chi2 = c.reduce((s, x) => s + (x - expected) ** 2 / expected, 0);
      // 자유도 99, p = 0.0001 임계값 ≈ 157
      expect(chi2).toBeLessThan(157);
    }
  });
});
