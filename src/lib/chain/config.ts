/**
 * 체인 모드 설정. NEXT_PUBLIC_CLAW_ADDRESS가 있으면 체인 모드, 없으면 로컬(localStorage) 모드.
 *
 *   NEXT_PUBLIC_CLAW_ADDRESS      PenguinClaw 주소
 *   NEXT_PUBLIC_CHAIN_ID          11155111(Sepolia, 기본) 또는 31337(anvil)
 *   NEXT_PUBLIC_RPC_URL           읽기용 RPC (없으면 체인 기본값)
 *   NEXT_PUBLIC_CLAW_FROM_BLOCK   배포 블록 (컬렉션 로그를 여기서부터 찾는다)
 *   NEXT_PUBLIC_EXPLORER_URL      블록 탐색기 주소 (없으면 체인 기본값: Sepolia Etherscan)
 */
import { type Address, type Chain, isAddress } from "viem";
import { foundry, sepolia } from "viem/chains";

export interface ChainConfig {
  chain: Chain;
  address: Address;
  rpcUrl: string;
  fromBlock: bigint;
  /** 블록 탐색기 (anvil이면 null) */
  explorer: string | null;
}

const CHAINS: Record<number, Chain> = { [sepolia.id]: sepolia, [foundry.id]: foundry };

// NEXT_PUBLIC_ 값은 빌드할 때 그대로 박혀야 하므로 process.env.X 형태로 직접 읽는다
export function readChainConfig(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_CLAW_ADDRESS: process.env.NEXT_PUBLIC_CLAW_ADDRESS,
    NEXT_PUBLIC_CHAIN_ID: process.env.NEXT_PUBLIC_CHAIN_ID,
    NEXT_PUBLIC_RPC_URL: process.env.NEXT_PUBLIC_RPC_URL,
    NEXT_PUBLIC_CLAW_FROM_BLOCK: process.env.NEXT_PUBLIC_CLAW_FROM_BLOCK,
    NEXT_PUBLIC_EXPLORER_URL: process.env.NEXT_PUBLIC_EXPLORER_URL,
  },
): ChainConfig | null {
  const address = env.NEXT_PUBLIC_CLAW_ADDRESS;
  if (!address || !isAddress(address)) return null;
  const chain = CHAINS[Number(env.NEXT_PUBLIC_CHAIN_ID ?? sepolia.id)];
  if (!chain) return null;
  return {
    chain,
    address,
    rpcUrl: env.NEXT_PUBLIC_RPC_URL || chain.rpcUrls.default.http[0],
    fromBlock: BigInt(env.NEXT_PUBLIC_CLAW_FROM_BLOCK || 0),
    explorer: (env.NEXT_PUBLIC_EXPLORER_URL || chain.blockExplorers?.default.url || "").replace(/\/$/, "") || null,
  };
}

export const txUrl = (explorer: string | null, hash: string) => (explorer ? `${explorer}/tx/${hash}` : null);
export const tokenUrl = (explorer: string | null, contract: string, tokenId: string) =>
  explorer ? `${explorer}/nft/${contract}/${tokenId}` : null;
