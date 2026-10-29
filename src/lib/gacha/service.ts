/**
 * 뽑기 결과 처리 계층. 화면은 이 인터페이스만 호출한다.
 *
 * 지금은 LocalGachaService(localStorage)만 있다.
 * Hardhat + Sepolia ERC-721을 붙일 때는 같은 인터페이스로 MintingGachaService를 만들어
 * `claimPrize`에서 컨트랙트 mint(to, dna, grade)를 호출하고 tokenId / txHash를 채워 돌려주면 된다.
 * DNA를 컨트랙트에서 만들게 바꾸면, mint 이벤트로 받은 dna로 owned.dna를 덮어쓰면 된다.
 */
import { applyOutcome, isPityPull, resolvePull } from "./engine";
import { markRevealed } from "./reveal";
import { loadState, saveState, emptyState } from "./storage";
import type { GachaState, OwnedPenguin, PullOutcome, Rates } from "./types";

export interface GachaService {
  load(): GachaState;
  /** 집게가 인형을 집은 순간 호출. 결과를 판정(성공 시 DNA 생성)하고 상태를 저장한다. */
  pull(state: GachaState, rates: Rates): { outcome: PullOutcome; state: GachaState; owned?: OwnedPenguin };
  /** 카드가 뒤집혀 공개된 순간 호출: 공개 대기에서 빼고 저장 */
  reveal(state: GachaState, serial: number): GachaState;
  /** 당첨된 인형을 소유권으로 확정한다 (로컬: 즉시 / 체인: 민팅). */
  claimPrize(owned: OwnedPenguin): Promise<OwnedPenguin>;
  willHitPity(state: GachaState, rates: Rates): boolean;
  reset(): GachaState;
  /** 개발자 모드: 천장 카운터를 직접 설정 */
  setPity(state: GachaState, count: number): GachaState;
}

export const localGachaService: GachaService = {
  load: loadState,

  pull(state, rates) {
    const outcome = resolvePull(state, rates);
    const next = applyOutcome(state, outcome);
    // 결과는 바로 저장하되, 화면에는 카드 공개 전까지 숨긴다
    if (next.owned) {
      next.state = {
        ...next.state,
        pendingReveal: [...state.pendingReveal, { serial: next.owned.serial, pityBefore: state.pityCount, pullsBefore: state.totalPulls }],
      };
    }
    saveState(next.state);
    return { outcome, ...next };
  },

  reveal(state, serial) {
    const s = markRevealed(state, serial);
    saveState(s);
    return s;
  },

  async claimPrize(owned) {
    return owned;
  },

  willHitPity: isPityPull,

  reset() {
    const s = emptyState();
    saveState(s);
    return s;
  },

  setPity(state, count) {
    const s = { ...state, pityCount: count };
    saveState(s);
    return s;
  },
};
