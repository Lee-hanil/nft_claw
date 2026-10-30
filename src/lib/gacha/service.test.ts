import { beforeEach, describe, expect, it } from "vitest";
import { installFakeStorage } from "@/test/helpers";
import { NORMAL_RATES } from "./config";
import { GachaError } from "./errors";
import { nextPending } from "./reveal";
import { createLocalGachaService } from "./service";
import { __resetStorageCache, loadState } from "./storage";

// rng가 늘 0이면 집게 성공 + 일반 등급
const alwaysWin = () => 0;
const alwaysMiss = () => 0.99;

beforeEach(() => {
  __resetStorageCache();
  installFakeStorage();
});

describe("LocalGachaService", () => {
  it("당첨은 확정 전(claimed: false) 공개 대기로 들어가고, 확정 → 공개 순으로 진행된다", async () => {
    const svc = createLocalGachaService(NORMAL_RATES, { rng: alwaysWin });
    const { owned, state } = await svc.pull();
    expect(nextPending(state)).toEqual({ owned, claimed: false });

    const claimed = await svc.claimPrize(owned!.serial);
    expect(nextPending(claimed)?.claimed).toBe(true);

    const revealed = await svc.reveal(owned!.serial);
    expect(revealed.pendingReveal).toEqual([]);
    expect(revealed.collection).toHaveLength(1);
  });

  it("탭 두 개가 번갈아 뽑아도 펭귄이 사라지지 않는다", async () => {
    const tabA = createLocalGachaService(NORMAL_RATES, { rng: alwaysWin });
    const tabB = createLocalGachaService(NORMAL_RATES, { rng: alwaysWin });
    await tabA.pull();
    await tabB.pull();
    await tabA.pull();
    const s = loadState();
    expect(s.collection.map((o) => o.serial).sort()).toEqual([1, 2, 3]);
    expect(s.totalPulls).toBe(3);
  });

  it("소유권 확정이 실패해도 당첨은 남아 있고, 재시도하면 확정된다", async () => {
    const svc = createLocalGachaService(NORMAL_RATES, { rng: alwaysWin });
    const { owned } = await svc.pull();
    svc.dev!.failNext("claim");

    const err = await svc.claimPrize(owned!.serial).catch((e) => e);
    expect(err).toBeInstanceOf(GachaError);
    expect(err.code).toBe("network");
    expect(nextPending(loadState())).toEqual({ owned, claimed: false });

    const retried = await svc.claimPrize(owned!.serial);
    expect(nextPending(retried)?.claimed).toBe(true);
  });

  it("뽑기 요청이 실패하면 판 수·천장이 그대로다", async () => {
    const svc = createLocalGachaService(NORMAL_RATES, { rng: alwaysMiss });
    await svc.pull();
    svc.dev!.failNext("pull");
    await expect(svc.pull()).rejects.toBeInstanceOf(GachaError);
    expect(loadState()).toMatchObject({ totalPulls: 1, pityCount: 1 });
  });

  it("결과 대기 초과(timeout)면 판정 전이고, resumePull에서 판정된다", async () => {
    const svc = createLocalGachaService(NORMAL_RATES, { rng: alwaysWin });
    svc.dev!.failNext("timeout");
    const err = await svc.pull().catch((e) => e);
    expect(err).toMatchObject({ code: "timeout", requestId: expect.any(String) });
    // 응답 전: 아직 아무것도 기록되지 않았다
    expect(loadState().totalPulls).toBe(0);

    const res = await svc.resumePull();
    expect(res?.owned?.serial).toBe(1);
    expect(nextPending(loadState())).toMatchObject({ claimed: false });
    // 다시 부르면 기다리는 요청이 없다
    expect(await svc.resumePull()).toBeNull();
  });

  it("결과를 기다리는 요청이 있으면 새로 뽑을 수 없다 (주소당 요청 하나)", async () => {
    const svc = createLocalGachaService(NORMAL_RATES, { rng: alwaysMiss });
    svc.dev!.failNext("timeout");
    await svc.pull().catch(() => {});
    await expect(svc.pull()).rejects.toMatchObject({ code: "unknown" });
    await svc.resumePull();
    await expect(svc.pull()).resolves.toMatchObject({ outcome: { kind: "miss" } });
    expect(loadState().totalPulls).toBe(2);
  });

  it("없는 펭귄을 확정하려 하면 GachaError", async () => {
    const svc = createLocalGachaService(NORMAL_RATES);
    await expect(svc.claimPrize(99)).rejects.toMatchObject({ code: "unknown" });
  });
});
