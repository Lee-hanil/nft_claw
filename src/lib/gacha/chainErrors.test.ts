import { BaseError, HttpRequestError, InsufficientFundsError, UserRejectedRequestError } from "viem";
import { describe, expect, it } from "vitest";
import { toChainError } from "./chainService";

// 화면은 code만 보고 안내를 고르므로, 지갑·RPC 오류가 어떤 code로 나뉘는지 확인한다
describe("toChainError", () => {
  it("잔액 부족(가스비)은 funds", () => {
    const e = new BaseError("트랜잭션 실패", { cause: new InsufficientFundsError() });
    expect(toChainError(e).code).toBe("funds");
  });

  it("지갑 거절은 그대로 rejected", () => {
    const e = new BaseError("트랜잭션 실패", { cause: new UserRejectedRequestError(new Error("denied")) });
    expect(toChainError(e).code).toBe("rejected");
  });

  it("RPC 연결 실패는 network", () => {
    const e = new BaseError("트랜잭션 실패", { cause: new HttpRequestError({ url: "http://127.0.0.1:8545" }) });
    expect(toChainError(e).code).toBe("network");
  });

  it("그 밖의 viem 오류는 unknown (원문은 message에 남는다)", () => {
    const e = new BaseError("Nonce provided for the transaction is lower than the current nonce");
    const g = toChainError(e);
    expect(g.code).toBe("unknown");
    expect(g.message).toMatch(/Nonce/);
  });
});
