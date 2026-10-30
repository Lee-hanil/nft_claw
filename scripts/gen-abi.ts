/**
 * Foundry 빌드 결과에서 PenguinClaw ABI를 TS 상수로 만든다 (viem 타입 추론용 as const).
 * 실행: npm run gen:abi   (forge build 후)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ARTIFACT = "contracts/out/PenguinClaw.sol/PenguinClaw.json";
export const ABI_PATH = "src/lib/chain/abi.ts";

export function renderAbi(artifactJson: string): string {
  const { abi } = JSON.parse(artifactJson) as { abi: unknown[] };
  return `// 자동 생성 파일. 원본: contracts/src/PenguinClaw.sol → npm run gen:abi. 직접 고치지 말 것.
export const penguinClawAbi = ${JSON.stringify(abi, null, 2)} as const;
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(ABI_PATH, renderAbi(readFileSync(ARTIFACT, "utf8")));
  console.log(`생성: ${ABI_PATH}`);
}
