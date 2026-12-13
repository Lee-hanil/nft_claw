/**
 * 뽑기 서비스가 던지는 오류. 화면은 code만 보고 문구와 재시도 방법을 정한다.
 *
 * 체인 연동 시:
 * - rejected: 지갑 서명 거절. 트랜잭션이 안 나갔으므로 아무 일도 없었다
 * - network:  RPC 실패. play() 전이면 아무 일도 없었다
 * - timeout:  play()는 체인에 들어갔지만 VRF 응답을 기다리다 시간 초과. 결과는 곧 체인에 기록되므로
 *             다시 뽑는 게 아니라 requestId로 결과를 다시 확인해야 한다 (GachaService.resumePull)
 * - limit:    오늘 플레이 한도를 다 썼다 (UTC 0시 = 한국시간 오전 9시 초기화)
 * - funds:    가스비로 낼 테스트 ETH가 부족하다. 트랜잭션이 안 나갔으므로 아무 일도 없었다
 */
export type GachaErrorCode = "rejected" | "network" | "timeout" | "limit" | "funds" | "unknown";

export class GachaError extends Error {
  readonly code: GachaErrorCode;
  /** timeout일 때: 결과를 기다리는 VRF 요청 번호 */
  readonly requestId?: string;

  constructor(code: GachaErrorCode, message?: string, { requestId }: { requestId?: string } = {}) {
    super(message ?? code);
    this.name = "GachaError";
    this.code = code;
    this.requestId = requestId;
  }
}

export const toGachaError = (e: unknown): GachaError =>
  e instanceof GachaError ? e : new GachaError("unknown", e instanceof Error ? e.message : String(e));
