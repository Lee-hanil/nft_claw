import { describe, expect, it } from "vitest";
import { readChainConfig, tokenUrl, txUrl } from "./config";

const ADDR = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

describe("readChainConfig", () => {
  it("주소가 없거나 틀리면 로컬 모드(null)", () => {
    expect(readChainConfig({})).toBeNull();
    expect(readChainConfig({ NEXT_PUBLIC_CLAW_ADDRESS: "0x123" })).toBeNull();
    expect(readChainConfig({ NEXT_PUBLIC_CLAW_ADDRESS: ADDR, NEXT_PUBLIC_CHAIN_ID: "1" })).toBeNull();
  });

  it("기본은 Sepolia + Etherscan", () => {
    const c = readChainConfig({ NEXT_PUBLIC_CLAW_ADDRESS: ADDR, NEXT_PUBLIC_CLAW_FROM_BLOCK: "123" })!;
    expect(c.chain.id).toBe(11155111);
    expect(c.explorer).toBe("https://sepolia.etherscan.io");
    expect(c.fromBlock).toBe(123n);
  });

  it("anvil은 탐색기가 없고, 직접 지정하면 그 주소", () => {
    expect(readChainConfig({ NEXT_PUBLIC_CLAW_ADDRESS: ADDR, NEXT_PUBLIC_CHAIN_ID: "31337" })!.explorer).toBeNull();
    const c = readChainConfig({ NEXT_PUBLIC_CLAW_ADDRESS: ADDR, NEXT_PUBLIC_CHAIN_ID: "31337", NEXT_PUBLIC_EXPLORER_URL: "https://x.test/" })!;
    expect(c.explorer).toBe("https://x.test");
  });

  it("탐색기 링크", () => {
    expect(txUrl("https://sepolia.etherscan.io", "0xab")).toBe("https://sepolia.etherscan.io/tx/0xab");
    expect(tokenUrl("https://sepolia.etherscan.io", ADDR, "7")).toBe(`https://sepolia.etherscan.io/nft/${ADDR}/7`);
    expect(txUrl(null, "0xab")).toBeNull();
  });
});
