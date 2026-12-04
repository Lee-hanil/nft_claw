import { describe, expect, it } from "vitest";
import { pickMode } from "./mode";

describe("pickMode", () => {
  it("주소가 있으면 체인 모드", () => {
    expect(pickMode({ search: "", hasChainConfig: true, devBuild: false })).toEqual({ debug: false, onChain: true });
  });

  it("주소가 없으면 로컬 모드", () => {
    expect(pickMode({ search: "", hasChainConfig: false, devBuild: false })).toEqual({ debug: false, onChain: false });
  });

  it("?local=1은 배포 빌드에서도 로컬(연습) 모드", () => {
    expect(pickMode({ search: "?local=1", hasChainConfig: true, devBuild: false })).toEqual({ debug: false, onChain: false });
  });

  it("?debug=1은 개발 빌드에서만 켜지고 로컬로 바뀐다", () => {
    expect(pickMode({ search: "?debug=1", hasChainConfig: true, devBuild: true })).toEqual({ debug: true, onChain: false });
    expect(pickMode({ search: "?debug=1", hasChainConfig: false, devBuild: true })).toEqual({ debug: true, onChain: false });
  });

  it("배포 빌드에서는 ?debug=1을 무시한다 (확률·조작 버튼 안 열림, 체인 모드 그대로)", () => {
    expect(pickMode({ search: "?debug=1", hasChainConfig: true, devBuild: false })).toEqual({ debug: false, onChain: true });
    expect(pickMode({ search: "?debug=1", hasChainConfig: false, devBuild: false })).toEqual({ debug: false, onChain: false });
  });
});
