/**
 * 뽑기 결과 처리 계층. 화면은 이 인터페이스만 호출한다.
 * 모든 호출은 비동기이고, 실패하면 GachaError를 던진다 (화면이 code를 보고 재시도 방법을 고른다).
 *
 * 구현은 두 가지:
 * - LocalGachaService (이 파일): localStorage, 브라우저에서 판정. 개발·연출 확인용
 * - ChainGachaService (chainService.ts): PenguinClaw 컨트랙트. 판정은 VRF 콜백 안에서
 * 화면(Game.tsx)은 NEXT_PUBLIC_CLAW_ADDRESS가 있으면 체인, 없거나 ?local=1·?debug=1(개발 빌드만)이면 로컬을 쓴다 (mode.ts).
 */
import { applyOutcome, isPityPull, resolvePull, type Rng } from "./engine";
import { GachaError } from "./errors";
import { markClaimed, markRevealed } from "./reveal";
import { emptyState, loadState, saveState, subscribeState } from "./storage";
import type { GachaState, OwnedPenguin, PullOutcome, PullProgress, Rates } from "./types";

export interface PullResult {
  outcome: PullOutcome;
  state: GachaState;
  owned?: OwnedPenguin;
}

export interface GachaService {
  readonly rates: Rates;
  load(): Promise<GachaState>;
  /**
   * 내리기를 누른 순간 호출. 결과가 정해질 때까지 기다린다. 당첨이면 공개 대기(claimed: false)에 넣는다.
   * 결과를 기다리는 요청이 이미 있으면 GachaError("unknown") (컨트랙트도 한 주소에 요청 하나만 허용)
   */
  pull(onProgress?: (p: PullProgress) => void): Promise<PullResult>;
  /** 결과를 못 받은 요청(timeout·새로고침)이 있으면 그 결과를 다시 기다린다. 없으면 null */
  resumePull(onProgress?: (p: PullProgress) => void): Promise<PullResult | null>;
  /** 당첨 인형을 소유권으로 확정한다. 성공하면 공개 대기의 claimed가 true가 된다 */
  claimPrize(serial: number): Promise<GachaState>;
  /** 카드가 뒤집혀 공개된 순간 호출: 공개 대기에서 뺀다 */
  reveal(serial: number): Promise<GachaState>;
  willHitPity(state: GachaState): boolean;
  /** 다른 탭·외부에서 상태가 바뀌면 알려준다. 해제 함수를 돌려준다 */
  subscribe(onChange: (state: GachaState) => void): () => void;
  /** 기록 초기화 (지울 수 있는 저장소만) */
  reset?(): Promise<GachaState>;
  /** 체인 모드: 지갑 연결·네트워크 전환. 바뀐 상태를 돌려준다 */
  wallet?: {
    connect(): Promise<GachaState>;
    switchNetwork(): Promise<GachaState>;
  };
  /** 개발자 모드 전용 */
  dev?: {
    setPity(count: number): GachaState;
    /**
     * 다음 호출 한 번을 실패시킨다 (재시도 UI 확인용).
     * timeout: 요청은 들어갔지만 응답을 못 받은 상황. resumePull을 부를 때 판정된다
     */
    failNext(op: DevFailure): void;
  };
}

export type DevFailure = "pull" | "timeout" | "claim";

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
  const failing = new Set<DevFailure>();
  const fail = (op: "pull" | "claim") => {
    if (!failing.delete(op)) return;
    throw new GachaError("network", op === "pull" ? "개발자 모드: 뽑기 요청 실패" : "개발자 모드: 소유권 확정 실패");
  };
  // 체인의 "VRF 응답을 기다리는 요청" 흉내. 판정은 응답이 올 때(resumePull) 한다
  let awaiting: string | null = null;
  let requestSeq = 0;

  const fakeHash = () => `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`;
  /** 블록 확인 3번 → 난수 도착 흉내 */
  const confirm = async (txHash: string, requestId: string, onProgress?: (p: PullProgress) => void) => {
    for (let n = 0; n <= 3; n++) {
      onProgress?.({ stage: "confirming", txHash, requestId, confirmations: n, required: 3 });
      // 블록 간격 흉내: 집게가 다 내려간 뒤에도 한 칸씩 오므리는 게 보이도록 내려가는 시간(1.1초)과 비슷하게
      await delay(latencyMs * 1.5);
    }
    onProgress?.({ stage: "fulfilled", txHash, requestId, fulfillTxHash: fakeHash() });
  };

  /** 체인에서는 VRF 콜백이 하는 일: 판정 → 상태 반영 → 저장 */
  const settle = (): PullResult => {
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
  };

  return {
    rates,

    async load() {
      return loadState();
    },

    async pull(onProgress) {
      if (awaiting) throw new GachaError("unknown", "결과를 기다리는 요청이 있습니다");
      // 체인과 같은 진행 단계를 흉내 낸다 (개발자 모드에서 진행 UI 확인용)
      onProgress?.({ stage: "signing" });
      await delay(latencyMs);
      fail("pull");
      const txHash = fakeHash();
      onProgress?.({ stage: "sent", txHash });
      const requestId = `local-${++requestSeq}`;
      if (failing.delete("timeout")) {
        awaiting = requestId;
        throw new GachaError("timeout", "개발자 모드: 응답 대기 초과", { requestId });
      }
      await confirm(txHash, requestId, onProgress);
      return settle();
    },

    async resumePull(onProgress) {
      if (!awaiting) return null;
      const requestId = awaiting;
      awaiting = null;
      await confirm(fakeHash(), requestId, onProgress);
      return settle();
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
      awaiting = null;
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
