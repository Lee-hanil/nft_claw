/**
 * GET /api/penguin/{tokenId}  →  펭귄 그림 (SVG)
 *
 * 컨트랙트의 imageBaseURI를 "https://<도메인>/api/penguin/" 으로 정하면
 * tokenURI의 image가 이 주소를 가리킨다. 그림은 카드와 같은 PenguinArt로 그린다.
 * DNA·등급은 체인에서 읽는다 (온체인 SVG로 옮기기 전까지의 방식).
 */
import { createElement } from "react";
import { BaseError, ContractFunctionRevertedError, createPublicClient, http } from "viem";
import { PenguinSvg } from "@/components/PenguinArt";
import { penguinClawAbi } from "@/lib/chain/abi";
import { readChainConfig } from "@/lib/chain/config";
import { penguinName } from "@/lib/dna/decode";
import type { Rarity } from "@/lib/gacha/types";

const GRADES: readonly Rarity[] = ["common", "rare", "legendary"];

const text = (status: number, body: string, maxAge = 0) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": `public, max-age=${maxAge}` } });

export async function GET(_req: Request, { params }: { params: Promise<{ tokenId: string }> }) {
  const { tokenId: raw } = await params;
  const m = /^(\d{1,20})(?:\.svg)?$/.exec(raw);
  if (!m) return text(400, "tokenId는 숫자여야 합니다");

  const config = readChainConfig();
  if (!config) return text(503, "컨트랙트 주소(NEXT_PUBLIC_CLAW_ADDRESS)가 설정되지 않았습니다");

  const client = createPublicClient({ chain: config.chain, transport: http(process.env.CLAW_RPC_URL || config.rpcUrl) });
  const tokenId = BigInt(m[1]);
  let dna: bigint;
  let grade: number;
  try {
    [dna, grade] = await Promise.all([
      client.readContract({ address: config.address, abi: penguinClawAbi, functionName: "dnaOf", args: [tokenId] }),
      client.readContract({ address: config.address, abi: penguinClawAbi, functionName: "gradeOf", args: [tokenId] }),
    ]);
  } catch (e) {
    const rev = e instanceof BaseError ? (e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null) : null;
    if (rev?.data?.errorName === "ERC721NonexistentToken") return text(404, "없는 펭귄입니다", 60);
    return text(502, "체인에서 읽지 못했습니다");
  }

  const dnaStr = dna.toString().padStart(16, "0");
  const rarity = GRADES[grade] ?? "common";
  // react-dom/server는 요청 때만 불러온다 (라우트 모듈을 가볍게)
  const { renderToStaticMarkup } = await import("react-dom/server");
  const svg = renderToStaticMarkup(
    // 훅 없는 PenguinSvg: 라우트 핸들러는 서버 컴포넌트용 React라 훅을 쓸 수 없다
    createElement(PenguinSvg, { dna: dnaStr, grade: rarity, showBg: true, size: 600, uid: "p", title: `${penguinName(dnaStr, rarity)} #${tokenId}` }),
  );
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // DNA는 바뀌지 않으므로 오래 캐시 (소각된 토큰은 tokenURI가 없어지므로 문제없음)
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
