/**
 * 뽑기 결과 처리 계층. 화면은 이 인터페이스만 호출한다.
 * 모든 호출은 비동기이고, 실패하면 GachaError를 던진다 (화면이 code를 보고 재시도 UI를 띄운다).
 *
 * 지금은 LocalGachaService(localStorage)만 있다.
 */
import { applyOutcome, isPityPull, resolvePull, type Rng } from "./engine";
import { GachaError } from "./errors";
import { markClaimed, markRevealed } from "./reveal";
import { emptyState, loadState, saveState, subscribeState } from "./storage";
import type { GachaState, OwnedPenguin, PullOutcome, Rates } from "./types";

export interface PullResult {
  outcome: PullOutcome;
  state: GachaState;
  owned?: OwnedPenguin;
}

export interface GachaService {
  readonly rates: Rates;
  load(): Promise<GachaState>;
  /** 내리기를 누른 순간 호출. 결과를 판정하고 저장한다. 당첨이면 공개 대기(claimed: false)에 넣는다 */
  pull(): Promise<PullResult>;
  /** 당첨 인형을 소유권으로 확정한다. 성공하면 공개 대기의 claimed가 true가 된다 */
  claimPrize(serial: number): Promise<GachaState>;
  /** 카드가 뒤집혀 공개된 순간 호출: 공개 대기에서 뺀다 */
  reveal(serial: number): Promise<GachaState>;
  willHitPity(state: GachaState): boolean;
  /** 다른 탭·외부에서 상태가 바뀌면 알려준다. 해제 함수를 돌려준다 */
  subscribe(onChange: (state: GachaState) => void): () => void;
  /** 기록 초기화 (지울 수 있는 저장소만) */
  reset?(): Promise<GachaState>;
  /** 개발자 모드 전용 */
  dev?: {
    setPity(count: number): GachaState;
    /** 다음 호출 한 번을 실패시킨다 (재시도 UI 확인용) */
    failNext(op: "pull" | "claim"): void;
  };
}

interface LocalOptions {
  rng?: Rng;
  now?: () => number;
  /** 체인처럼 응답이 늦는 상황 흉내 (ms) */
  latencyMs?: number;
}

const delay = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

/**
 * 매 호출마다 저장소에서 최신 상태를 읽고 → 바꾸고 → 저장한다.
 * 화면이 들고 있던 상태를 그대로 덮어쓰지 않으므로, 탭이 여러 개여도 펭귄이 사라지지 않는다.
 */
export function createLocalGachaService(rates: Rates, { rng = Math.random, now = Date.now, latencyMs = 0 }: LocalOptions = {}): GachaService {
  const failing = new Set<"pull" | "claim">();
  const fail = (op: "pull" | "claim") => {
    if (!failing.delete(op)) return;
    throw new GachaError("network", op === "pull" ? "개발자 모드: 뽑기 요청 실패" : "개발자 모드: 소유권 확정 실패");
  };

  return {
    rates,

    async load() {
      return loadState();
    },

    async pull() {
      await delay(latencyMs);
      fail("pull");
      const state = loadState();
      const outcome = resolvePull(state, rates, rng);
      const next = applyOutcome(state, outcome, now());
      // 결과는 바로 저장하되, 화면에는 소유권 확정 + 카드 공개 전까지 숨긴다
      if (next.owned) {
        next.state = {
          ...next.state,
          pendingReveal: [
            ...state.pendingReveal,
            { serial: next.owned.serial, pityBefore: state.pityCount, pullsBefore: state.totalPulls, claimed: false },
          ],
        };
      }
      saveState(next.state);
      return { outcome, ...next };
    },

    async claimPrize(serial) {
      await delay(latencyMs);
      fail("claim");
      const state = loadState();
      const owned = state.collection.find((o) => o.serial === serial);
      if (!owned) throw new GachaError("unknown", `펭귄 #${serial}을 찾을 수 없습니다`);
      // 로컬은 토큰이 없으므로 그대로 확정
      const s = markClaimed(state, serial, owned);
      saveState(s);
      return s;
    },

    async reveal(serial) {
      const s = markRevealed(loadState(), serial);
      saveState(s);
      return s;
    },

    willHitPity: (state) => isPityPull(state, rates),

    subscribe: subscribeState,

    async reset() {
      const s = emptyState();
      saveState(s);
      return s;
    },

    dev: {
      setPity(count) {
        const s = { ...loadState(), pityCount: count };
        saveState(s);
        return s;
      },
      failNext(op) {
        failing.add(op);
      },
    },
  };
}
