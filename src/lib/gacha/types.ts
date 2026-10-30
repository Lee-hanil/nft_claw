export type Rarity = "common" | "rare" | "legendary";

/** 집게가 실패한 지점 (연출용. 컨트랙트는 성공·실패만 판정하고, 지점은 화면이 requestId로 정한다) */
export type FailStage = "slip" | "lift" | "carry";

export interface PullOutcomeMiss {
  kind: "miss";
  stage: FailStage;
  /** 떨어지는 높이 비율 0~1 (lift/carry 연출용) */
  dropAt: number;
}

export interface PullOutcomeWin {
  kind: "win";
  rarity: Rarity;
  /** 16자리 DNA. 특성은 lib/dna/decode.ts 로 해석 */
  dna: string;
  pityTriggered: boolean;
}

export type PullOutcome = PullOutcomeMiss | PullOutcomeWin;

/** 컬렉션에 저장되는 펭귄 1마리 (= 토큰 1개) */
export interface OwnedPenguin {
  /** 로컬: 1부터 매기는 번호 / 체인: tokenId와 같은 값 */
  serial: number;
  dna: string;
  rarity: Rarity;
  obtainedAt: number;
  pity: boolean;
  /** 체인: PlayResolved 이벤트의 tokenId (claimPrize에서 ownerOf 확인 후 채움) */
  tokenId?: string;
  /** 체인: 민팅이 일어난 VRF 콜백 트랜잭션 */
  txHash?: string;
}

/** 뽑혔지만 아직 카드가 뒤집히지 않은 펭귄 (스포일러 방지용, 새로고침해도 유지) */
export interface PendingReveal {
  serial: number;
  /** 이 판 직전의 천장 카운터·총 판 수 (공개 전까지 화면에 이 값을 보여준다) */
  pityBefore: number;
  pullsBefore: number;
  /** 소유권 확정(claimPrize)이 끝났는지. 확정 전에는 카드를 띄우지 않고, 실패하면 재시도한다 */
  claimed: boolean;
}

export interface GachaState {
  /** 레어 이상을 못 뽑은 연속 플레이 횟수 */
  pityCount: number;
  totalPulls: number;
  nextSerial: number;
  collection: OwnedPenguin[];
  pendingReveal: PendingReveal[];
}

export interface Rates {
  catchRate: number;
  rarity: Record<Rarity, number>;
  pityLimit: number;
}
