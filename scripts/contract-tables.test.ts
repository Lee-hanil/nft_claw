import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIXTURE_PATH, renderFixture, renderSolidity, SOL_PATH } from "./contract-tables";

describe("컨트랙트용 생성 파일", () => {
  it.each([
    [SOL_PATH, renderSolidity],
    [FIXTURE_PATH, renderFixture],
  ])("%s 가 traits.ts와 같다 (다르면 npm run gen:contracts)", (path, render) => {
    expect(readFileSync(path, "utf8")).toBe(render());
  });
});
