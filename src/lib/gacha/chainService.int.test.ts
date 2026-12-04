/**
 * ChainGachaService 통합 테스트: anvil + VRF Mock + 실제 PenguinClaw 컨트랙트.
 * anvil이 없으면 건너뛴다 (Foundry 설치 필요, contracts/out 빌드 필요).
 */
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Address, createWalletClient, http, UserRejectedRequestError } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { ANVIL_KEYS, deployLocal, findAnvil, startAnvil, startFulfiller } from "../../../scripts/local-chain";
import { penguinClawAbi } from "@/lib/chain/abi";
import type { ChainConfig } from "@/lib/chain/config";
import { keyWallet, type WalletAdapter } from "@/lib/chain/wallet";
import { createChainGachaService } from "./chainService";
import { GachaError } from "./errors";
import { nextPending, visibleState } from "./reveal";
import type { GachaService, PullResult } from "./service";
import type { GachaState, PullProgress } from "./types";

const ready = !!findAnvil() && existsSync("contracts/out/PenguinClaw.sol/PenguinClaw.json");

const memoryStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe.skipIf(!ready)("ChainGachaService (anvil)", { timeout: 60_000 }, () => {
  let anvil: Awaited<ReturnType<typeof startAnvil>>;
  let rpcUrl: string;
  let deployed: Awaited<ReturnType<typeof deployLocal>>;
  let fulfiller: ReturnType<typeof startFulfiller>;

  const player = privateKeyToAccount(ANVIL_KEYS[1]);
  const config = (): ChainConfig => ({ chain: foundry, address: deployed.claw, rpcUrl, fromBlock: deployed.fromBlock, explorer: null });
  const service = (opts: { wallet?: WalletAdapter; storage?: ReturnType<typeof memoryStorage>; timeoutMs?: number; cfg?: ChainConfig } = {}): GachaService =>
    createChainGachaService({
      config: opts.cfg ?? config(),
      wallet: opts.wallet ?? keyWallet(player, foundry, rpcUrl),
      storage: opts.storage ?? memoryStorage(),
      pollMs: 100,
      timeoutMs: opts.timeoutMs ?? 20_000,
    });

  beforeAll(async () => {
    anvil = await startAnvil({ port: 18545 + Math.floor(Math.random() * 1000) });
    rpcUrl = anvil.rpcUrl;
    deployed = await deployLocal({ rpcUrl, dailyLimit: 1000 });
    fulfiller = startFulfiller({ rpcUrl, coordinator: deployed.coordinator, claw: deployed.claw, mine: true, pollMs: 50 });
  }, 60_000);
  afterAll(() => {
    fulfiller?.stop();
    anvil?.stop();
  });

  /** 당첨될 때까지 (Mock 난수는 requestId로 정해진다) */
  async function pullUntilWin(svc: GachaService): Promise<PullResult> {
    for (let i = 0; i < 40; i++) {
      const r = await svc.pull();
      if (r.owned) return r;
    }
    throw new Error("40판 안에 당첨 없음");
  }

  it("지갑 상태·하루 한도를 읽는다", async () => {
    const s = await service().load();
    expect(s.chain).toMatchObject({ account: player.address, wrongNetwork: false, explorer: null, daily: { limit: 1000 } });
  });

  it("진행 단계: 서명 → 전송됨 → 블록 확인(0..3/3) → 난수 도착", async () => {
    const stages: PullProgress[] = [];
    await service().pull((p) => stages.push(p));
    const names = stages.map((p) => p.stage);
    expect(names[0]).toBe("signing");
    expect(names[1]).toBe("sent");
    expect(names.at(-1)).toBe("fulfilled");
    expect(names.slice(2, -1).every((n) => n === "confirming")).toBe(true);
    const fulfilled = stages.at(-1) as Extract<PullProgress, { stage: "fulfilled" }>;
    expect(fulfilled.txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(fulfilled.fulfillTxHash).not.toBe(fulfilled.txHash);
  });

  it("당첨: 공개 대기(미확정) → claimPrize → reveal", async () => {
    const svc = service();
    const r = await pullUntilWin(svc);
    expect(r.outcome.kind).toBe("win");
    expect(r.owned).toMatchObject({ tokenId: String(r.owned!.serial), txHash: expect.stringMatching(/^0x/) });
    expect(nextPending(r.state)).toMatchObject({ claimed: false, owned: { serial: r.owned!.serial } });
    // 공개 전에는 화면 컬렉션에 안 보인다
    expect(visibleState(r.state).collection.some((o) => o.serial === r.owned!.serial)).toBe(false);

    const claimed = await svc.claimPrize(r.owned!.serial);
    expect(nextPending(claimed)?.claimed).toBe(true);
    const revealed = await svc.reveal(r.owned!.serial);
    expect(revealed.pendingReveal).toEqual([]);
    expect(revealed.collection[0].serial).toBe(r.owned!.serial);
  });

  it("새로 연 화면(새 서비스)도 로그에서 컬렉션을 복원하고, 소각한 펭귄은 뺀다", async () => {
    const before = await service().load();
    expect(before.collection.length).toBeGreaterThan(0);
    const burnId = BigInt(before.collection[0].serial);
    const w = createWalletClient({ account: player, chain: foundry, transport: http(rpcUrl) });
    await w.writeContract({ address: deployed.claw, abi: penguinClawAbi, functionName: "burn", args: [burnId] });
    await new Promise((r) => setTimeout(r, 300));
    const after = await service().load();
    expect(after.collection.map((o) => o.serial)).not.toContain(Number(burnId));
    expect(after.totalPulls).toBe(before.totalPulls);
  });

  it("응답이 늦으면 timeout(requestId), 새로고침 뒤 resumePull로 이어 받는다", async () => {
    const storage = memoryStorage();
    fulfiller.control.paused = true;
    const err = await service({ storage, timeoutMs: 800 }).pull().catch((e) => e);
    expect(err).toBeInstanceOf(GachaError);
    expect(err).toMatchObject({ code: "timeout", requestId: expect.any(String) });

    // 기다리는 동안 새로 뽑으려 하면 같은 timeout(결과 확인 유도)
    await expect(service({ storage }).pull()).rejects.toMatchObject({ code: "timeout" });

    fulfiller.control.paused = false;
    const resumed = await service({ storage }).resumePull();
    expect(resumed).not.toBeNull();
    expect(await service({ storage }).resumePull()).toBeNull();
  });

  it("play 영수증이 오면 결과 전에 오늘 n판을 올려 알린다 (천장·판 수는 그대로)", async () => {
    const svc = service({ timeoutMs: 800 });
    const before = await svc.load();
    const seen: GachaState[] = [];
    const off = svc.subscribe((s) => seen.push(s));
    fulfiller.control.paused = true;
    try {
      await expect(svc.pull()).rejects.toMatchObject({ code: "timeout" });
      const early = seen.find((s) => s.chain!.daily.used === before.chain!.daily.used + 1);
      expect(early).toBeDefined();
      expect(early!.pityCount).toBe(before.pityCount);
      expect(early!.totalPulls).toBe(before.totalPulls);
      expect(early!.collection.length).toBe(before.collection.length);
    } finally {
      off();
      fulfiller.control.paused = false;
    }
    expect(await svc.resumePull()).not.toBeNull();
  });

  it("저장값이 없는 기기에서도 기다리는 판을 체인에서 찾아 이어 받는다", async () => {
    fulfiller.control.paused = true;
    await service({ timeoutMs: 500 }).pull().catch(() => {});
    fulfiller.control.paused = false;
    const resumed = await service({ storage: memoryStorage() }).resumePull();
    expect(resumed?.outcome.kind).toMatch(/win|miss/);
  });

  it("서명을 거절하면 rejected, 아무것도 기록되지 않는다", async () => {
    const base = keyWallet(player, foundry, rpcUrl);
    const rejecting: WalletAdapter = {
      ...base,
      sendPlay: async () => {
        throw new UserRejectedRequestError(new Error("User denied"));
      },
    };
    const before = await service().load();
    await expect(service({ wallet: rejecting }).pull()).rejects.toMatchObject({ code: "rejected" });
    const after = await service().load();
    expect(after.chain!.daily.used).toBe(before.chain!.daily.used);
  });

  it("하루 한도를 다 쓰면 limit", async () => {
    const small = await deployLocal({ rpcUrl, dailyLimit: 1 });
    const f = startFulfiller({ rpcUrl, coordinator: small.coordinator, claw: small.claw, mine: true, pollMs: 50 });
    try {
      const cfg: ChainConfig = { ...config(), address: small.claw, fromBlock: small.fromBlock };
      await service({ cfg }).pull();
      const s = await service({ cfg }).load();
      expect(s.chain!.daily).toEqual({ used: 1, limit: 1 });
      await expect(service({ cfg }).pull()).rejects.toMatchObject({ code: "limit" });
    } finally {
      f.stop();
    }
  });

  it("전체 합산 한도: 다른 주소라도 모두 합쳐 다 차면 limit, 상태에 global이 보인다", async () => {
    const small = await deployLocal({ rpcUrl, dailyLimit: 50, globalDailyLimit: 1 });
    const f = startFulfiller({ rpcUrl, coordinator: small.coordinator, claw: small.claw, mine: true, pollMs: 50 });
    try {
      const cfg: ChainConfig = { ...config(), address: small.claw, fromBlock: small.fromBlock };
      await service({ cfg }).pull();
      const other = keyWallet(privateKeyToAccount(ANVIL_KEYS[2]), foundry, rpcUrl);
      const s = await service({ cfg, wallet: other }).load();
      expect(s.chain).toMatchObject({ daily: { used: 0, limit: 50 }, global: { used: 1, limit: 1 } });
      await expect(service({ cfg, wallet: other }).pull()).rejects.toMatchObject({ code: "limit" });
    } finally {
      f.stop();
    }
  });

  it("지갑이 연결되지 않았으면 빈 상태 + 연결 필요", async () => {
    const none: WalletAdapter = { ...keyWallet(player, foundry, rpcUrl), getAccount: async () => null as Address | null };
    const s = await service({ wallet: none }).load();
    expect(s.chain).toMatchObject({ account: null, daily: { used: 0, limit: 1000 } });
    expect(s.collection).toEqual([]);
  });
});
