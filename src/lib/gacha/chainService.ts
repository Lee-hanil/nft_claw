/**
 * 체인 모드 뽑기 서비스 (PenguinClaw + Chainlink VRF v2.5).
 * 판정은 전부 컨트랙트 콜백에서 하고, 여기서는 play()를 보내고 결과 이벤트를 기다려 화면 상태로 바꾼다.
 *
 * 화면용으로만 쓰는 값은 localStorage에 (체인, 컨트랙트, 주소)별로 둔다:
 *   pendingReveal  아직 카드를 뒤집지 않은 당첨 (스포일러 방지)
 *   awaiting       결과를 기다리는 판 (새로고침·timeout 뒤 이어 받기)
 */
import {
  type Address,
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  type Hash,
  http,
  HttpRequestError,
  InsufficientFundsError,
  parseEventLogs,
  type PublicClient,
  TimeoutError,
  UserRejectedRequestError,
  WaitForTransactionReceiptTimeoutError,
  zeroAddress,
} from "viem";
import { penguinClawAbi } from "@/lib/chain/abi";
import type { ChainConfig } from "@/lib/chain/config";
import type { WalletAdapter } from "@/lib/chain/wallet";
import { FAIL_STAGE_WEIGHTS, NORMAL_RATES } from "./config";
import { isPityPull } from "./engine";
import { GachaError } from "./errors";
import { markClaimed, markRevealed } from "./reveal";
import type { GachaService, PullResult } from "./service";
import type { ChainStatus, FailStage, GachaState, OwnedPenguin, PendingReveal, PullOutcome, PullProgress, Rarity } from "./types";

const GRADES: readonly Rarity[] = ["common", "rare", "legendary"];

interface Awaiting {
  txHash: Hash;
  requestId?: string;
  /** play 트랜잭션이 들어간 블록 */
  block?: string;
  /** 이 판 직전의 천장·판 수 (공개 전까지 화면에 이 값을 보여준다) */
  pityBefore: number;
  pullsBefore: number;
}

interface Overlay {
  pendingReveal: PendingReveal[];
  awaiting?: Awaiting;
}

interface PlayerInfo {
  pity: number;
  plays: number;
  playsToday: number;
  limit: number;
  pendingRequest: bigint;
}

export interface ChainServiceOptions {
  config: ChainConfig;
  wallet: WalletAdapter;
  publicClient?: PublicClient;
  /** 결과 확인 주기 (ms) */
  pollMs?: number;
  /** 이 시간이 지나도 결과가 없으면 timeout (ms) */
  timeoutMs?: number;
  /** getLogs 한 번에 볼 블록 수 (공개 RPC 제한 대비) */
  logChunk?: bigint;
  storage?: Pick<Storage, "getItem" | "setItem">;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** viem·지갑 오류 → GachaError */
export function toChainError(e: unknown): GachaError {
  if (e instanceof GachaError) return e;
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return new GachaError("rejected", e.shortMessage);
    const rev = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    if (rev?.data?.errorName === "DailyLimitReached") return new GachaError("limit", rev.shortMessage);
    if (rev?.data?.errorName === "GlobalDailyLimitReached") return new GachaError("limit", "오늘 전체 판이 다 찼어요");
    if (rev?.data?.errorName === "PlayInFlight") {
      return new GachaError("timeout", "결과를 기다리는 판이 있습니다", { requestId: String(rev.data.args?.[0]) });
    }
    if (e.walk((x) => x instanceof InsufficientFundsError)) return new GachaError("funds", e.shortMessage);
    if (e.walk((x) => x instanceof HttpRequestError || x instanceof TimeoutError)) return new GachaError("network", e.shortMessage);
    return new GachaError("unknown", e.shortMessage);
  }
  if ((e as { code?: number })?.code === 4001) return new GachaError("rejected");
  return new GachaError("unknown", e instanceof Error ? e.message : String(e));
}

/** 실패 연출 지점은 판정과 무관하므로 requestId에서 정한다 (같은 판은 늘 같은 연출) */
export function missFromRequestId(requestId: bigint): PullOutcome {
  const total = FAIL_STAGE_WEIGHTS.slip + FAIL_STAGE_WEIGHTS.lift + FAIL_STAGE_WEIGHTS.carry;
  const r = (Number(requestId % 1000n) / 1000) * total;
  const stage: FailStage = r < FAIL_STAGE_WEIGHTS.slip ? "slip" : r < FAIL_STAGE_WEIGHTS.slip + FAIL_STAGE_WEIGHTS.lift ? "lift" : "carry";
  return { kind: "miss", stage, dropAt: 0.25 + (Number((requestId / 1000n) % 1000n) / 1000) * 0.5 };
}

export function createChainGachaService({
  config,
  wallet,
  pollMs = 3_000,
  publicClient = createPublicClient({ chain: config.chain, transport: http(config.rpcUrl), pollingInterval: pollMs }) as PublicClient,
  timeoutMs = 5 * 60_000,
  logChunk = 9_000n,
  storage = typeof localStorage === "undefined" ? undefined : localStorage,
}: ChainServiceOptions): GachaService {
  const contract = { address: config.address, abi: penguinClawAbi } as const;
  const rates = NORMAL_RATES; // 컨트랙트 상수와 같음 (engine.test.ts에서 확인)

  // ── 화면용 저장값 ──
  const key = (account: Address) => `nft-claw:chain:${config.chain.id}:${config.address.toLowerCase()}:${account.toLowerCase()}`;
  const readOverlay = (account: Address): Overlay => {
    try {
      const raw = storage?.getItem(key(account));
      const v = raw ? (JSON.parse(raw) as Overlay) : null;
      return { pendingReveal: Array.isArray(v?.pendingReveal) ? v.pendingReveal : [], awaiting: v?.awaiting };
    } catch {
      return { pendingReveal: [] };
    }
  };
  const writeOverlay = (account: Address, o: Overlay) => {
    try {
      storage?.setItem(key(account), JSON.stringify(o));
    } catch {
      // 저장 불가: 이어 받기만 안 될 뿐 체인 기록은 그대로
    }
  };

  // ── 컬렉션 (PlayResolved 로그를 이어서 읽는다) ──
  // tokenId → 펭귄 + 그 판의 requestId (기다리는 판의 토큰을 숨길 때 쓴다)
  let cache: { account: Address; scannedTo: bigint; wins: Map<number, { owned: OwnedPenguin; requestId: string }>; burned: Set<number> } | null = null;

  const toOwned = (args: { grade?: number; dna?: bigint; tokenId?: bigint; pity?: boolean }, txHash: Hash): OwnedPenguin => ({
    serial: Number(args.tokenId),
    dna: String(args.dna).padStart(16, "0"),
    rarity: GRADES[args.grade ?? 0],
    obtainedAt: 0,
    pity: !!args.pity,
    tokenId: String(args.tokenId),
    txHash,
  });

  async function scan(account: Address) {
    if (cache?.account !== account) cache = { account, scannedTo: config.fromBlock - 1n, wins: new Map(), burned: new Set() };
    const c = cache;
    const latest = await publicClient.getBlockNumber();
    for (let from = c.scannedTo + 1n; from <= latest; from += logChunk) {
      const to = from + logChunk - 1n > latest ? latest : from + logChunk - 1n;
      const [resolved, burns] = await Promise.all([
        publicClient.getContractEvents({ ...contract, eventName: "PlayResolved", args: { player: account }, fromBlock: from, toBlock: to }),
        publicClient.getContractEvents({ ...contract, eventName: "Transfer", args: { from: account, to: zeroAddress }, fromBlock: from, toBlock: to }),
      ]);
      for (const l of resolved) {
        if (l.args.win) c.wins.set(Number(l.args.tokenId), { owned: toOwned(l.args, l.transactionHash), requestId: String(l.args.requestId) });
      }
      for (const l of burns) c.burned.add(Number(l.args.tokenId));
      c.scannedTo = to;
    }
    return c;
  }

  const readInfo = async (account: Address): Promise<PlayerInfo> => {
    const [pity, plays, playsToday, limit, pendingRequest] = await publicClient.readContract({ ...contract, functionName: "playerInfo", args: [account] });
    return { pity, plays, playsToday, limit, pendingRequest };
  };

  let requiredConfirmations: number | null = null;
  const readRequired = async () =>
    (requiredConfirmations ??= Number(await publicClient.readContract({ ...contract, functionName: "requestConfirmations" })));

  const readGlobal = async () => {
    const [used, limit] = await publicClient.readContract({ ...contract, functionName: "globalPlayInfo" });
    return { used, limit };
  };

  async function status(account: Address | null, info: PlayerInfo | null): Promise<ChainStatus> {
    const [chainId, limit, global] = await Promise.all([
      account ? wallet.getChainId() : null,
      info ? info.limit : publicClient.readContract({ ...contract, functionName: "dailyLimit" }).then(Number),
      readGlobal(),
    ]);
    return {
      walletAvailable: wallet.available,
      account,
      wrongNetwork: !!account && chainId !== config.chain.id,
      networkName: config.chain.name,
      contract: config.address,
      explorer: config.explorer,
      daily: { used: info?.playsToday ?? 0, limit },
      global,
    };
  }

  async function snapshot(): Promise<GachaState> {
    try {
      const account = wallet.available ? await wallet.getAccount() : null;
      if (!account) return { pityCount: 0, totalPulls: 0, nextSerial: 0, collection: [], pendingReveal: [], chain: await status(null, null) };
      const [info, c] = await Promise.all([readInfo(account), scan(account)]);
      const ov = readOverlay(account);
      // 결과를 기다리는 판(awaiting)의 토큰과 천장 변화는 집게 연출 전까지 숨긴다
      const hiddenRequest = ov.awaiting?.requestId;
      const collection = [...c.wins.values()]
        .filter((w) => !c.burned.has(w.owned.serial) && w.requestId !== hiddenRequest)
        .map((w) => w.owned)
        .sort((a, b) => b.serial - a.serial);
      const serials = new Set(collection.map((o) => o.serial));
      return {
        pityCount: ov.awaiting ? ov.awaiting.pityBefore : info.pity,
        totalPulls: ov.awaiting ? ov.awaiting.pullsBefore : info.plays,
        nextSerial: 0,
        collection,
        pendingReveal: ov.pendingReveal.filter((p) => serials.has(p.serial)),
        chain: await status(account, info),
      };
    } catch (e) {
      throw toChainError(e);
    }
  }

  // subscribe한 화면들. play 영수증이 오면 바로 새 상태를 보낸다 (오늘 n판이 결과 전에 오르도록)
  const listeners = new Set<(state: GachaState) => void>();
  const notify = () =>
    snapshot().then(
      (s) => listeners.forEach((l) => l(s)),
      () => {},
    );

  const requireAccount = async () => {
    const account = await wallet.getAccount();
    if (!account) throw new GachaError("unknown", "지갑을 연결해 주세요");
    if ((await wallet.getChainId()) !== config.chain.id) throw new GachaError("unknown", `${config.chain.name} 네트워크로 바꿔 주세요`);
    return account;
  };

  /** play 트랜잭션 이후: 영수증 → requestId → 확인 블록 → PlayResolved */
  async function follow(account: Address, aw: Awaiting, onProgress?: (p: PullProgress) => void): Promise<PullResult> {
    const deadline = Date.now() + timeoutMs;
    const save = () => writeOverlay(account, { ...readOverlay(account), awaiting: aw });

    if (!aw.requestId || !aw.block) {
      let receipt;
      try {
        receipt = await publicClient.waitForTransactionReceipt({ hash: aw.txHash, pollingInterval: pollMs, timeout: timeoutMs });
      } catch (e) {
        if (e instanceof WaitForTransactionReceiptTimeoutError) throw new GachaError("timeout", "트랜잭션 확인이 늦어지고 있습니다");
        throw toChainError(e);
      }
      if (receipt.status !== "success") {
        writeOverlay(account, { ...readOverlay(account), awaiting: undefined });
        throw new GachaError("unknown", "트랜잭션이 실패했습니다");
      }
      const [req] = parseEventLogs({ abi: penguinClawAbi, logs: receipt.logs, eventName: "PlayRequested" });
      aw.requestId = String(req.args.requestId);
      aw.block = String(receipt.blockNumber);
      save();
      // 컨트랙트의 playsToday는 이미 올라갔다. 천장·판 수·토큰은 awaiting이라 결과 전까지 숨겨진다
      await notify();
    }

    const requestId = BigInt(aw.requestId);
    const fromBlock = BigInt(aw.block);
    const required = await readRequired();
    for (;;) {
      const [resolved, cleared, latest] = await Promise.all([
        publicClient.getContractEvents({ ...contract, eventName: "PlayResolved", args: { requestId }, fromBlock }),
        publicClient.getContractEvents({ ...contract, eventName: "PlayCleared", args: { requestId }, fromBlock }),
        publicClient.getBlockNumber(),
      ]);
      if (resolved.length) {
        const ev = resolved[0];
        onProgress?.({ stage: "fulfilled", txHash: aw.txHash, requestId: aw.requestId, fulfillTxHash: ev.transactionHash });
        return finish(account, aw, ev.args, ev.transactionHash);
      }
      if (cleared.length) {
        writeOverlay(account, { ...readOverlay(account), awaiting: undefined });
        throw new GachaError("unknown", "응답이 오지 않아 무효 처리된 판입니다");
      }
      onProgress?.({
        stage: "confirming",
        txHash: aw.txHash,
        requestId: aw.requestId,
        confirmations: Math.min(Number(latest - fromBlock), required),
        required,
      });
      if (Date.now() > deadline) throw new GachaError("timeout", "난수 응답이 늦어지고 있습니다", { requestId: aw.requestId });
      await sleep(pollMs);
    }
  }

  async function finish(
    account: Address,
    aw: Awaiting,
    args: { requestId?: bigint; win?: boolean; grade?: number; dna?: bigint; tokenId?: bigint; pity?: boolean },
    fulfillTx: Hash,
  ): Promise<PullResult> {
    const ov = readOverlay(account);
    let owned: OwnedPenguin | undefined;
    let outcome: PullOutcome;
    if (args.win) {
      owned = toOwned(args, fulfillTx);
      outcome = { kind: "win", rarity: owned.rarity, dna: owned.dna, pityTriggered: owned.pity };
      if (!ov.pendingReveal.some((p) => p.serial === owned!.serial)) {
        ov.pendingReveal.push({ serial: owned.serial, pityBefore: aw.pityBefore, pullsBefore: aw.pullsBefore, claimed: false });
      }
    } else {
      outcome = missFromRequestId(args.requestId ?? 0n);
    }
    writeOverlay(account, { pendingReveal: ov.pendingReveal, awaiting: undefined });
    return { outcome, owned, state: await snapshot() };
  }

  /** 기다리는 판을 체인에서 찾는다 (저장값이 없을 때: 다른 기기·지운 저장소) */
  async function findAwaiting(account: Address, info: PlayerInfo): Promise<Awaiting | null> {
    if (info.pendingRequest === 0n) return null;
    const latest = await publicClient.getBlockNumber();
    for (let to = latest; to >= config.fromBlock; to -= logChunk) {
      const from = to - logChunk + 1n > config.fromBlock ? to - logChunk + 1n : config.fromBlock;
      const [log] = await publicClient.getContractEvents({
        ...contract,
        eventName: "PlayRequested",
        args: { player: account, requestId: info.pendingRequest },
        fromBlock: from,
        toBlock: to,
      });
      if (log) {
        return { txHash: log.transactionHash, requestId: String(info.pendingRequest), block: String(log.blockNumber), pityBefore: info.pity, pullsBefore: info.plays };
      }
      if (from === config.fromBlock) break;
    }
    return null;
  }

  return {
    rates,

    load: snapshot,

    async pull(onProgress) {
      try {
        const account = await requireAccount();
        const before = await readInfo(account);
        if (before.pendingRequest !== 0n) {
          throw new GachaError("timeout", "결과를 기다리는 판이 있습니다", { requestId: String(before.pendingRequest) });
        }
        if (before.playsToday >= before.limit) throw new GachaError("limit", "오늘 한도를 다 썼습니다");
        const global = await readGlobal();
        if (global.used >= global.limit) throw new GachaError("limit", "오늘 전체 판이 다 찼어요");
        // 보내기 전에 실행해 보고 revert 이유를 먼저 받는다 (지갑 팝업 전에)
        await publicClient.simulateContract({ ...contract, functionName: "play", account });
        onProgress?.({ stage: "signing" });
        const txHash = await wallet.sendPlay(config.address, account, config.chain);
        const aw: Awaiting = { txHash, pityBefore: before.pity, pullsBefore: before.plays };
        writeOverlay(account, { ...readOverlay(account), awaiting: aw });
        onProgress?.({ stage: "sent", txHash });
        return await follow(account, aw, onProgress);
      } catch (e) {
        throw toChainError(e);
      }
    },

    async resumePull(onProgress) {
      try {
        const account = await wallet.getAccount();
        if (!account) return null;
        let aw = readOverlay(account).awaiting ?? null;
        if (!aw) {
          aw = await findAwaiting(account, await readInfo(account));
          if (!aw) return null;
          writeOverlay(account, { ...readOverlay(account), awaiting: aw });
        }
        onProgress?.({ stage: "sent", txHash: aw.txHash });
        return await follow(account, aw, onProgress);
      } catch (e) {
        throw toChainError(e);
      }
    },

    async claimPrize(serial) {
      try {
        const account = await requireAccount();
        const owner = await publicClient.readContract({ ...contract, functionName: "ownerOf", args: [BigInt(serial)] });
        if (owner.toLowerCase() !== account.toLowerCase()) throw new GachaError("unknown", `펭귄 #${serial}의 주인이 아닙니다`);
        const ov = readOverlay(account);
        writeOverlay(account, { ...ov, pendingReveal: ov.pendingReveal.map((p) => (p.serial === serial ? { ...p, claimed: true } : p)) });
        const s = await snapshot();
        const owned = s.collection.find((o) => o.serial === serial);
        return owned ? markClaimed(s, serial, owned) : s;
      } catch (e) {
        throw toChainError(e);
      }
    },

    async reveal(serial) {
      const account = await wallet.getAccount();
      if (account) {
        const ov = readOverlay(account);
        writeOverlay(account, { ...ov, pendingReveal: ov.pendingReveal.filter((p) => p.serial !== serial) });
      }
      const s = await snapshot();
      return markRevealed(s, serial);
    },

    willHitPity: (state) => isPityPull(state, rates),

    subscribe(onChange) {
      const refresh = () => snapshot().then(onChange, () => {});
      listeners.add(onChange);
      const off = wallet.onChange(refresh);
      // 날짜가 바뀌어 한도가 풀리거나, 다른 기기에서 플레이한 것을 반영
      const timer = setInterval(refresh, 20_000);
      return () => {
        listeners.delete(onChange);
        off();
        clearInterval(timer);
      };
    },

    wallet: {
      async connect() {
        try {
          await wallet.connect();
          if ((await wallet.getChainId()) !== config.chain.id) await wallet.switchChain(config.chain);
          return await snapshot();
        } catch (e) {
          throw toChainError(e);
        }
      },
      async switchNetwork() {
        try {
          await wallet.switchChain(config.chain);
          return await snapshot();
        } catch (e) {
          throw toChainError(e);
        }
      },
    },
  };
}
