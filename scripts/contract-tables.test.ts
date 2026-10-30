import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIXTURE_PATH, renderFixture, renderSolidity, SOL_PATH } from "./contract-tables";
import { ABI_PATH, ARTIFACT, renderAbi } from "./gen-abi";

describe("컨트랙트용 생성 파일", () => {
  it.each([
    [SOL_PATH, renderSolidity],
    [FIXTURE_PATH, renderFixture],
  ])("%s 가 traits.ts와 같다 (다르면 npm run gen:contracts)", (path, render) => {
    expect(readFileSync(path, "utf8")).toBe(render());
  });
});

describe("컨트랙트 ABI", () => {
  // forge build 결과가 있을 때만 (Foundry 없는 환경에서는 건너뜀)
  it.skipIf(!existsSync(ARTIFACT))("src/lib/chain/abi.ts 가 빌드 결과와 같다 (다르면 npm run gen:abi)", () => {
    expect(readFileSync(ABI_PATH, "utf8")).toBe(renderAbi(readFileSync(ARTIFACT, "utf8")));
  });
});
