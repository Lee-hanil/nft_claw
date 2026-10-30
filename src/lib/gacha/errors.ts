/**
 * 뽑기 서비스가 던지는 오류. 화면은 code만 보고 문구와 재시도 여부를 정한다.
 * 체인 연동 시: 지갑 서명 거절 → rejected, RPC 실패 → network, 응답(VRF·영수증) 대기 초과 → timeout
 */
export type GachaErrorCode = "rejected" | "network" | "timeout" | "unknown";

export class GachaError extends Error {
  readonly code: GachaErrorCode;

  constructor(code: GachaErrorCode, message?: string) {
    super(message ?? code);
    this.name = "GachaError";
    this.code = code;
  }
}

export const toGachaError = (e: unknown): GachaError =>
  e instanceof GachaError ? e : new GachaError("unknown", e instanceof Error ? e.message : String(e));
