/**
 * 지갑 어댑터. 서비스는 이 인터페이스만 쓴다.
 * - injectedWallet: 브라우저 지갑 (MetaMask 등 EIP-1193 window.ethereum)
 * - keyWallet: 개인키로 서명 (테스트·로컬 체인용)
 */
import {
  type Account,
  type Address,
  type Chain,
  createWalletClient,
  custom,
  type EIP1193Provider,
  http,
  type Hash,
  type WalletClient,
} from "viem";
import { penguinClawAbi } from "./abi";

export interface WalletAdapter {
  readonly available: boolean;
  /** 이미 연결된 계정 (팝업 없이 확인만). 없으면 null */
  getAccount(): Promise<Address | null>;
  getChainId(): Promise<number | null>;
  /** 연결 요청 (지갑 팝업) */
  connect(): Promise<Address>;
  switchChain(chain: Chain): Promise<void>;
  /** play() 전송 */
  sendPlay(contract: Address, account: Address, chain: Chain): Promise<Hash>;
  /** 계정·네트워크가 바뀌면 알려준다 */
  onChange(cb: () => void): () => void;
}

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

const sendPlay = (client: WalletClient, contract: Address, account: Address | Account, chain: Chain) =>
  client.writeContract({ address: contract, abi: penguinClawAbi, functionName: "play", account, chain });

export function injectedWallet(provider: EIP1193Provider | undefined = typeof window === "undefined" ? undefined : window.ethereum): WalletAdapter {
  const client = provider ? createWalletClient({ transport: custom(provider) }) : null;
  const need = () => {
    if (!client) throw new Error("지갑이 없습니다");
    return client;
  };
  return {
    available: !!client,
    async getAccount() {
      if (!client) return null;
      const [a] = await client.getAddresses();
      return a ?? null;
    },
    async getChainId() {
      return client ? client.getChainId() : null;
    },
    async connect() {
      const [a] = await need().requestAddresses();
      return a;
    },
    async switchChain(chain) {
      const c = need();
      try {
        await c.switchChain({ id: chain.id });
      } catch (e) {
        // 지갑에 없는 네트워크(4902)면 추가부터
        if ((e as { code?: number }).code === 4902 || /Unrecognized chain/i.test(String(e))) {
          await c.addChain({ chain });
          await c.switchChain({ id: chain.id });
        } else throw e;
      }
    },
    sendPlay: (contract, account, chain) => sendPlay(need(), contract, account, chain),
    onChange(cb) {
      if (!provider) return () => {};
      provider.on("accountsChanged", cb);
      provider.on("chainChanged", cb);
      return () => {
        provider.removeListener("accountsChanged", cb);
        provider.removeListener("chainChanged", cb);
      };
    },
  };
}

export function keyWallet(account: Account, chain: Chain, rpcUrl: string): WalletAdapter {
  const client = createWalletClient({ account, chain, transport: http(rpcUrl) });
  return {
    available: true,
    getAccount: async () => account.address,
    getChainId: async () => chain.id,
    connect: async () => account.address,
    switchChain: async () => {},
    sendPlay: (contract, _a, c) => sendPlay(client, contract, account, c),
    onChange: () => () => {},
  };
}
