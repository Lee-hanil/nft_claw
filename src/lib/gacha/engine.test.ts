import { describe, expect, it } from "vitest";
import { expectRate, seeded } from "@/test/helpers";
import { NORMAL_RATES, DEBUG_RATES } from "./config";
import { applyOutcome, resolvePull, rollPityRarity, rollRarity } from "./engine";
import { emptyState } from "./storage";
import type { GachaState, Rarity } from "./types";

const fresh = (): GachaState => emptyState();

describe("확률 설정", () => {
  it.each([
    ["일반", NORMAL_RATES],
    ["개발자", DEBUG_RATES],
  ])("%s 모드 등급 확률 합이 1", (_, rates) => {
    const sum = Object.values(rates.rarity).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 12);
  });
});

describe("컨트랙트 정수 상수와 일치 (README 온체인 구조)", () => {
  it("집게 성공 = CATCH_BPS / 10_000, 등급 = 정수 / 100_000, 천장 = 200", () => {
    expect(NORMAL_RATES.catchRate * 10_000).toBe(3000);
    expect(Math.round(NORMAL_RATES.rarity.common * 100_000)).toBe(89_900);
    expect(Math.round(NORMAL_RATES.rarity.rare * 100_000)).toBe(10_000);
    expect(Math.round(NORMAL_RATES.rarity.legendary * 100_000)).toBe(100);
    expect(NORMAL_RATES.pityLimit).toBe(200);
  });
});

describe("몬테카를로: 판정 확률", () => {
  it("집게 성공률이 catchRate를 따른다", () => {
    const rng = seeded(11);
    const N = 300_000;
    let wins = 0;
    for (let i = 0; i < N; i++) if (resolvePull(fresh(), NORMAL_RATES, rng).kind === "win") wins++;
    expectRate(wins, N, NORMAL_RATES.catchRate);
  });

  it("성공 시 등급 확률이 표와 같다 (일반 89.9% / 레어 10% / 전설 0.1%)", () => {
    const rng = seeded(12);
    const N = 1_000_000;
    const counts: Record<Rarity, number> = { common: 0, rare: 0, legendary: 0 };
    for (let i = 0; i < N; i++) counts[rollRarity(NORMAL_RATES, rng)]++;
    for (const r of ["common", "rare", "legendary"] as const) expectRate(counts[r], N, NORMAL_RATES.rarity[r]);
  });

  it("천장 등급은 레어:전설 = 10:0.1 비율을 유지한다", () => {
    const rng = seeded(13);
    const N = 1_000_000;
    let legend = 0;
    let common = 0;
    for (let i = 0; i < N; i++) {
      const r = rollPityRarity(NORMAL_RATES, rng);
      if (r === "common") common++;
      if (r === "legendary") legend++;
    }
    expect(common).toBe(0);
    const { rare, legendary } = NORMAL_RATES.rarity;
    expectRate(legend, N, legendary / (rare + legendary));
  });
});

describe("천장", () => {
  it("199판 연속 레어 미만이면 200번째 판은 무조건 레어 이상", () => {
    const rng = seeded(14);
    for (let i = 0; i < 10_000; i++) {
      const o = resolvePull({ ...fresh(), pityCount: NORMAL_RATES.pityLimit - 1 }, NORMAL_RATES, rng);
      expect(o.kind).toBe("win");
      if (o.kind === "win") {
        expect(o.pityTriggered).toBe(true);
        expect(o.rarity).not.toBe("common");
      }
    }
  });

  it("몬테카를로: 50만 판 연속 플레이에서 레어 미만 연속이 199판을 넘지 않고, 천장 직후 카운터가 0이 된다", () => {
    const rng = seeded(15);
    const N = 500_000;
    let state = fresh();
    let streak = 0;
    let maxStreak = 0;
    let pityHits = 0;
    let rarePlus = 0;
    // 반복마다 expect를 부르면 느리므로 어긋난 횟수만 센다
    let badPityStreak = 0;
    let badReset = 0;
    let badCounter = 0;
    for (let i = 0; i < N; i++) {
      const outcome = resolvePull(state, NORMAL_RATES, rng);
      const next = applyOutcome(state, outcome, 0).state;
      const hit = outcome.kind === "win" && outcome.rarity !== "common";
      if (outcome.kind === "win" && outcome.pityTriggered) {
        pityHits++;
        if (streak !== NORMAL_RATES.pityLimit - 1) badPityStreak++;
      }
      if (hit) {
        rarePlus++;
        if (next.pityCount !== 0) badReset++;
        streak = 0;
      } else {
        streak++;
        maxStreak = Math.max(maxStreak, streak);
      }
      if (next.pityCount !== streak) badCounter++;
      // 컬렉션이 커지면 복사 비용이 커지므로 시뮬레이션에서는 비운다
      state = { ...next, collection: [] };
    }
    expect({ badPityStreak, badReset, badCounter }).toEqual({ badPityStreak: 0, badReset: 0, badCounter: 0 });
    expect(maxStreak).toBeLessThanOrEqual(NORMAL_RATES.pityLimit - 1);
    expect(pityHits).toBeGreaterThan(0);
    // 천장 없이 기대되는 레어 이상 비율(성공 30% × 10.1%)보다 높아야 한다
    expect(rarePlus / N).toBeGreaterThan(NORMAL_RATES.catchRate * (NORMAL_RATES.rarity.rare + NORMAL_RATES.rarity.legendary));
  });
});

describe("applyOutcome", () => {
  it("일련번호가 1씩 늘고 총 판 수는 실패해도 늘어난다", () => {
    let s = fresh();
    s = applyOutcome(s, { kind: "miss", stage: "slip", dropAt: 0.5 }).state;
    const r = applyOutcome(s, { kind: "win", rarity: "common", dna: "0".repeat(16), pityTriggered: false }, 42);
    expect(r.owned).toMatchObject({ serial: 1, obtainedAt: 42 });
    expect(r.state).toMatchObject({ totalPulls: 2, nextSerial: 2, pityCount: 2 });
  });
});
