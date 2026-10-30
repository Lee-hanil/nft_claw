/**
 * 카드 공개 전 스포일러 방지.
 * 저장된 상태(진짜 결과)와 화면에 보여줄 상태를 분리한다. 순수 함수만 둔다.
 */
import type { GachaState, OwnedPenguin } from "./types";

/** 화면용 상태: 공개 대기 중인 펭귄을 빼고, 천장·총 판 수는 그 판 직전 값으로 */
export function visibleState(state: GachaState): GachaState {
  if (!state.pendingReveal.length) return state;
  const hidden = new Set(state.pendingReveal.map((p) => p.serial));
  const first = state.pendingReveal[0];
  return {
    ...state,
    collection: state.collection.filter((o) => !hidden.has(o.serial)),
    pityCount: first.pityBefore,
    totalPulls: first.pullsBefore,
  };
}

/** 다음에 공개할 펭귄 (가장 먼저 뽑힌 것)과 소유권 확정 여부 */
export function nextPending(state: GachaState): { owned: OwnedPenguin; claimed: boolean } | undefined {
  const first = state.pendingReveal[0];
  const owned = first && state.collection.find((o) => o.serial === first.serial);
  return owned && { owned, claimed: first.claimed };
}

export function markClaimed(state: GachaState, serial: number, claimed: OwnedPenguin): GachaState {
  return {
    ...state,
    collection: state.collection.map((o) => (o.serial === serial ? claimed : o)),
    pendingReveal: state.pendingReveal.map((p) => (p.serial === serial ? { ...p, claimed: true } : p)),
  };
}

export function markRevealed(state: GachaState, serial: number): GachaState {
  return { ...state, pendingReveal: state.pendingReveal.filter((p) => p.serial !== serial) };
}
