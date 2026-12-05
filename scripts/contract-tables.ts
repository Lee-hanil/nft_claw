/**
 * traits.ts(특성 표)에서 컨트랙트용 파일을 만든다. 특성 표의 원본은 traits.ts 하나뿐이다.
 *
 *   contracts/src/generated/PenguinTraits.sol   가중치·이름 상수 라이브러리
 *   contracts/test/fixtures/traits.json         JS decode 결과 (Solidity 해석이 같은지 Foundry 테스트로 확인)
 *
 * 실행: npm run gen:contracts
 * 표를 고치고 다시 생성하지 않으면 vitest(contract-tables.test.ts)가 실패한다.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { decodeDnaIndexes, GRADE_TIER, pickVariant } from "@/lib/dna/decode";
import { generateDna } from "@/lib/dna/generate";
import { TRAIT_PARTS, TRAIT_RARITY_LABEL } from "@/lib/dna/traits";
import type { Rarity } from "@/lib/gacha/types";
import { seeded } from "@/test/helpers";

export const SOL_PATH = "contracts/src/generated/PenguinTraits.sol";
export const FIXTURE_PATH = "contracts/test/fixtures/traits.json";

const hex = (bytes: number[]) => bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
const lit = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? `"${s}"` : `unicode"${s}"`);
const ind = (n: number) => " ".repeat(n);

/** 부위·인덱스별로 문자열을 돌려주는 if 체인 */
function stringSwitch(fn: string, pick: (part: number, idx: number) => string) {
  const lines = [`    function ${fn}(uint256 part, uint256 idx) internal pure returns (string memory) {`];
  TRAIT_PARTS.forEach((part, p) => {
    lines.push(`${ind(8)}if (part == ${p}) {`);
    part.variants.forEach((_, i) => lines.push(`${ind(12)}if (idx == ${i}) return ${lit(pick(p, i))};`));
    lines.push(`${ind(8)}}`);
  });
  lines.push(`${ind(8)}revert UnknownTrait(part, idx);`, "    }");
  return lines.join("\n");
}

export function renderSolidity(): string {
  const counts = TRAIT_PARTS.map((p) => p.variants.length);
  // 부위마다 [tier0 가중치들][tier1][tier2]
  const weights = TRAIT_PARTS.flatMap((p) => [0, 1, 2].flatMap((t) => p.variants.map((v) => v.weight[t])));
  return `// SPDX-License-Identifier: MIT
// 자동 생성 파일. 원본: src/lib/dna/traits.ts → npm run gen:contracts. 직접 고치지 말 것.
pragma solidity ^0.8.24;

/// @notice 펭귄 특성 표 (부위 ${TRAIT_PARTS.length}개, 특성 ${counts.reduce((a, b) => a + b, 0)}종)
library PenguinTraits {
    error UnknownTrait(uint256 part, uint256 idx);

    uint256 internal constant PARTS = ${TRAIT_PARTS.length};
    /// 부위별 특성 수
    bytes internal constant COUNTS = hex"${hex(counts)}";
    /// 부위 순서대로, 부위마다 [일반 풀 가중치들][레어 풀][전설 풀]. 풀마다 합 100
    bytes internal constant WEIGHTS = hex"${hex(weights)}";

    function partKey(uint256 part) internal pure returns (string memory) {
${TRAIT_PARTS.map((p, i) => `${ind(8)}if (part == ${i}) return ${lit(p.key)};`).join("\n")}
        revert UnknownTrait(part, 0);
    }

    function partLabel(uint256 part) internal pure returns (string memory) {
${TRAIT_PARTS.map((p, i) => `${ind(8)}if (part == ${i}) return ${lit(p.label)};`).join("\n")}
        revert UnknownTrait(part, 0);
    }

${stringSwitch("variantName", (p, i) => TRAIT_PARTS[p].variants[i].name)}

${stringSwitch("variantRarity", (p, i) => TRAIT_RARITY_LABEL[TRAIT_PARTS[p].variants[i].rarity])}
}
`;
}

export function renderFixture(): string {
  // 1) 부위·풀·유전자(00~99) 전부 → 특성 인덱스
  const pickTable: number[] = [];
  TRAIT_PARTS.forEach((part) => {
    for (let tier = 0; tier < 3; tier++) for (let gene = 0; gene < 100; gene++) pickTable.push(pickVariant(gene, part.variants, tier));
  });
  // 2) DNA 자리 해석까지 포함한 무작위 표본 (경계값 포함)
  const rng = seeded(20261030);
  const dnas = ["0000000000000000", "9999999999999999", "0102030405060708", "9989796959493929"];
  while (dnas.length < 120) dnas.push(generateDna(rng));
  const grades: Rarity[] = dnas.map((_, i) => (["common", "rare", "legendary"] as const)[i % 3]);
  const indexes = dnas.flatMap((dna, i) => decodeDnaIndexes(dna, grades[i]));
  return `${JSON.stringify({ pickTable, dnas, grades: grades.map((g) => GRADE_TIER[g]), indexes })}\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(SOL_PATH, renderSolidity());
  writeFileSync(FIXTURE_PATH, renderFixture());
  console.log(`생성: ${SOL_PATH}, ${FIXTURE_PATH}`);
}
