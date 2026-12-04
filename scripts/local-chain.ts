/**
 * 로컬 체인 (anvil) + VRF Mock + PenguinClaw + 로컬 VRF 응답기.
 * 지갑·테스트 LINK 없이 체인 모드 전체 흐름(전송 → 블록 확인 → 난수 도착 → 공개)을 돌려 볼 수 있다.
 *
 *   npm run chain:local     anvil(블록 2초) 실행 → 배포 → 응답기 실행, .env.local에 넣을 값 출력
 *
 * 응답기는 실제 VRF 노드처럼 요청 블록에서 requestConfirmations 블록이 지난 뒤 난수를 보낸다.
 * 테스트(chainService.int.test.ts)와 브라우저 E2E도 이 파일의 함수를 쓴다.
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Abi, type Address, createPublicClient, createTestClient, createWalletClient, type Hex, http, parseEventLogs } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { penguinClawAbi } from "@/lib/chain/abi";

/** anvil 기본 계정 (공개된 테스트 키) */
export const ANVIL_KEYS = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
] as const satisfies readonly Hex[];

const KEY_HASH = "0x787d74caea10b2b357790d5b5247c2f63d1d91572a9846f780606e4d953677ae";
const CONFIRMATIONS = 3;

export function readArtifact(file: string, name: string): { abi: Abi; bytecode: Hex } {
  const path = `contracts/out/${file}/${name}.json`;
  if (!existsSync(path)) throw new Error(`${path} 없음: cd contracts && forge build`);
  const j = JSON.parse(readFileSync(path, "utf8")) as { abi: Abi; bytecode: { object: Hex } };
  return { abi: j.abi, bytecode: j.bytecode.object };
}

export function findAnvil(): string | null {
  const candidates = [process.env.ANVIL_BIN, join(homedir(), ".foundry/bin/anvil")].filter(Boolean) as string[];
  for (const c of candidates) if (existsSync(c)) return c;
  const which = spawnSync("which", ["anvil"], { encoding: "utf8" });
  return which.status === 0 ? which.stdout.trim() : null;
}

/** anvil 실행. blockTime이 없으면 거래가 있을 때만 블록을 만든다 */
export async function startAnvil({ port = 8545, blockTime }: { port?: number; blockTime?: number } = {}) {
  const bin = findAnvil();
  if (!bin) throw new Error("anvil을 찾을 수 없습니다 (Foundry 설치 필요)");
  const args = ["--port", String(port), "--silent", ...(blockTime ? ["--block-time", String(blockTime)] : [])];
  const proc: ChildProcess = spawn(bin, args, { stdio: "ignore" });
  const rpcUrl = `http://127.0.0.1:${port}`;
  const client = createPublicClient({ chain: foundry, transport: http(rpcUrl), pollingInterval: 100 });
  for (let i = 0; i < 100; i++) {
    try {
      await client.getChainId();
      return { rpcUrl, stop: () => proc.kill() };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  proc.kill();
  throw new Error("anvil이 시작되지 않았습니다");
}

/** VRF Mock + 구독 + PenguinClaw 배포 */
export async function deployLocal({ rpcUrl, dailyLimit = 50, globalDailyLimit = 1000 }: { rpcUrl: string; dailyLimit?: number; globalDailyLimit?: number }) {
  const account = privateKeyToAccount(ANVIL_KEYS[0]);
  const wallet = createWalletClient({ account, chain: foundry, transport: http(rpcUrl), pollingInterval: 100 });
  const pub = createPublicClient({ chain: foundry, transport: http(rpcUrl), pollingInterval: 100 });
  const mock = readArtifact("VRFCoordinatorV2_5Mock.sol", "VRFCoordinatorV2_5Mock");
  const claw = readArtifact("PenguinClaw.sol", "PenguinClaw");

  const deploy = async (abi: Abi, bytecode: Hex, args: readonly unknown[]) => {
    const hash = await wallet.deployContract({ abi, bytecode, args });
    const r = await pub.waitForTransactionReceipt({ hash });
    return { address: r.contractAddress as Address, block: r.blockNumber };
  };
  const send = async (address: Address, abi: Abi, functionName: string, args: readonly unknown[]) => {
    const hash = await wallet.writeContract({ address, abi, functionName, args });
    return pub.waitForTransactionReceipt({ hash });
  };

  const coordinator = await deploy(mock.abi, mock.bytecode, [1n, 1n, 10n ** 18n]);
  const created = await send(coordinator.address, mock.abi, "createSubscription", []);
  const [sub] = parseEventLogs({ abi: mock.abi, logs: created.logs, eventName: "SubscriptionCreated" }) as unknown as { args: { subId: bigint } }[];
  await send(coordinator.address, mock.abi, "fundSubscription", [sub.args.subId, 10n ** 27n]);
  const deployed = await deploy(claw.abi, claw.bytecode, [coordinator.address, KEY_HASH, sub.args.subId, CONFIRMATIONS, 300_000, false, dailyLimit, globalDailyLimit]);
  await send(coordinator.address, mock.abi, "addConsumer", [sub.args.subId, deployed.address]);
  return { claw: deployed.address, coordinator: coordinator.address, fromBlock: deployed.block, owner: account };
}

/**
 * 로컬 VRF 응답기: PlayRequested를 보고, 요청 블록 + requestConfirmations가 지나면 Mock으로 난수를 보낸다.
 * mine: 자동 채굴이 없는 anvil이면 직접 블록을 만든다 (테스트용)
 */
export function startFulfiller({ rpcUrl, coordinator, claw, mine = false, pollMs = 300 }: { rpcUrl: string; coordinator: Address; claw: Address; mine?: boolean; pollMs?: number }) {
  const account = privateKeyToAccount(ANVIL_KEYS[0]);
  const wallet = createWalletClient({ account, chain: foundry, transport: http(rpcUrl), pollingInterval: 100 });
  const pub = createPublicClient({ chain: foundry, transport: http(rpcUrl), pollingInterval: 100 });
  const test = createTestClient({ chain: foundry, mode: "anvil", transport: http(rpcUrl), pollingInterval: 100 });
  const mock = readArtifact("VRFCoordinatorV2_5Mock.sol", "VRFCoordinatorV2_5Mock");
  const queue = new Map<bigint, bigint>(); // requestId → 요청 블록
  let from = 0n;
  let stopped = false;
  /** 테스트에서 응답을 잠시 멈추게 (timeout 흉내) */
  const control = { paused: false };

  const tick = async () => {
    const latest = await pub.getBlockNumber();
    if (latest >= from) {
      const logs = await pub.getContractEvents({ address: claw, abi: penguinClawAbi, eventName: "PlayRequested", fromBlock: from, toBlock: latest });
      for (const l of logs) queue.set(l.args.requestId!, l.blockNumber);
      from = latest + 1n;
    }
    if (control.paused) return;
    for (const [requestId, block] of queue) {
      let now = await pub.getBlockNumber();
      if (mine && now < block + BigInt(CONFIRMATIONS)) {
        await test.mine({ blocks: Number(block + BigInt(CONFIRMATIONS) - now) });
        now = await pub.getBlockNumber();
      }
      if (now < block + BigInt(CONFIRMATIONS)) continue;
      queue.delete(requestId);
      const hash = await wallet.writeContract({ address: coordinator, abi: mock.abi, functionName: "fulfillRandomWords", args: [requestId, claw] });
      await pub.waitForTransactionReceipt({ hash });
    }
  };
  const loop = async () => {
    while (!stopped) {
      try {
        await tick();
      } catch (e) {
        if (!stopped) console.error("[fulfiller]", e instanceof Error ? e.message : e);
      }
      await new Promise((r) => setTimeout(r, pollMs));
    }
  };
  void loop();
  return {
    control,
    stop: () => {
      stopped = true;
    },
  };
}

async function main() {
  const external = process.argv.includes("--rpc") ? process.argv[process.argv.indexOf("--rpc") + 1] : null;
  const anvil = external ? null : await startAnvil({ port: 8545, blockTime: 2 });
  const rpcUrl = external ?? anvil!.rpcUrl;
  const d = await deployLocal({ rpcUrl });
  startFulfiller({ rpcUrl, coordinator: d.coordinator, claw: d.claw, pollMs: 500 });
  console.log(`
로컬 체인 준비 완료 (Ctrl+C로 종료)
.env.local 에 넣을 값:

NEXT_PUBLIC_CLAW_ADDRESS=${d.claw}
NEXT_PUBLIC_CHAIN_ID=31337
NEXT_PUBLIC_RPC_URL=${rpcUrl}
NEXT_PUBLIC_CLAW_FROM_BLOCK=${d.fromBlock}

MetaMask: 네트워크 ${rpcUrl} (체인 ID 31337) 추가, 계정 가져오기 ${ANVIL_KEYS[1]}
`);
  process.on("SIGINT", () => {
    anvil?.stop();
    process.exit(0);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
