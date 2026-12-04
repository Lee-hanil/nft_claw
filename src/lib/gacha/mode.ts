/**
 * 화면이 어떤 서비스를 쓸지 정한다.
 * - 컨트랙트 주소가 설정돼 있으면 체인 모드
 * - ?local=1, 또는 주소가 없으면 로컬(연습) 모드
 * - ?debug=1(개발자 모드: 확률 올림·실패 버튼)은 개발 빌드(next dev)에서만. 배포 빌드에서는 무시한다
 */
export interface ModeInput {
  search: string;
  hasChainConfig: boolean;
  /** next dev면 true. next build로 만든 배포본은 false */
  devBuild: boolean;
}

export interface Mode {
  debug: boolean;
  onChain: boolean;
}

export function pickMode({ search, hasChainConfig, devBuild }: ModeInput): Mode {
  const params = new URLSearchParams(search);
  const debug = devBuild && params.get("debug") === "1";
  const onChain = hasChainConfig && !debug && params.get("local") !== "1";
  return { debug, onChain };
}

/** Next가 빌드할 때 값을 박는다 (next dev = development, next build = production) */
export const IS_DEV_BUILD = process.env.NODE_ENV === "development";
