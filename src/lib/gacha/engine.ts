/**
 * 뽑기 판정 엔진. 순수 함수만 둔다 (화면·저장소·체인과 무관).
 * 나중에 서버나 컨트랙트(VRF 등)로 판정을 옮길 때 이 파일을 그대로 옮기거나 대체하면 된다.
 */
import { generateDna } from "@/lib/dna/generate";
import { FAIL_STAGE_WEIGHTS } from "./config";
import type { FailStage, GachaState, OwnedPenguin, PullOutcome, Rarity, Rates } from "./types";

export type Rng = () => number;

function pickWeighted<K extends string>(weights: Record<K, number>, rng: Rng): K {
  const entries = Object.entries(weights) as [K, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return k;
  }
  return entries[entries.length - 1][0];
}

export function rollRarity(rates: Rates, rng: Rng): Rarity {
  return pickWeighted(rates.rarity, rng);
}

/** 천장: 레어 이상만 놓고 비율을 유지한 채 다시 굴린다 (전설 0.1 : 레어 10) */
export function rollPityRarity(rates: Rates, rng: Rng): Rarity {
  return pickWeighted({ rare: rates.rarity.rare, legendary: rates.rarity.legendary }, rng);
}

/** 이번 플레이가 천장(레어 확정)인지 */
export const isPityPull = (state: GachaState, rates: Rates) => state.pityCount + 1 >= rates.pityLimit;

/** 한 번의 플레이를 판정한다. 성공하면 등급을 정하고 DNA를 새로 만든다. */
export function resolvePull(state: GachaState, rates: Rates, rng: Rng = Math.random): PullOutcome {
  if (isPityPull(state, rates)) {
    return { kind: "win", rarity: rollPityRarity(rates, rng), dna: generateDna(rng), pityTriggered: true };
  }
  if (rng() >= rates.catchRate) {
    const stage: FailStage = pickWeighted(FAIL_STAGE_WEIGHTS, rng);
    return { kind: "miss", stage, dropAt: 0.25 + rng() * 0.5 };
  }
  return { kind: "win", rarity: rollRarity(rates, rng), dna: generateDna(rng), pityTriggered: false };
}

/** 판정 결과를 상태에 반영한 새 상태를 돌려준다 */
export function applyOutcome(state: GachaState, outcome: PullOutcome, now = Date.now()): { state: GachaState; owned?: OwnedPenguin } {
  const totalPulls = state.totalPulls + 1;
  if (outcome.kind === "miss") {
    return { state: { ...state, totalPulls, pityCount: state.pityCount + 1 } };
  }
  const { rarity, dna, pityTriggered } = outcome;
  const owned: OwnedPenguin = {
    serial: state.nextSerial,
    dna,
    rarity,
    obtainedAt: now,
    pity: pityTriggered,
  };
  return {
    owned,
    state: {
      ...state,
      totalPulls,
      nextSerial: state.nextSerial + 1,
      pityCount: rarity === "common" ? state.pityCount + 1 : 0,
      collection: [owned, ...state.collection],
    },
  };
}
