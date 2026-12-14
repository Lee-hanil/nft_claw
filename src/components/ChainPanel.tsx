"use client";

import type { ReactNode } from "react";
import type { ChainStatus } from "@/lib/gacha/types";
import { GlassNotice, SEPOLIA_FAUCET } from "./ClaimStatus";
import { Meter } from "./Panels";

/** 하루 한도는 UTC 0시에 초기화 = 한국시간 오전 9시 */
export const DAILY_RESET_LABEL = "매일 오전 9시(한국시간) 초기화";

/**
 * 연습(로컬) 모드 주소. 서비스는 화면을 처음 열 때 정해지므로 Link가 아니라 <a>로 새로 불러온다
 * (배포 빌드에서도 ?local=1은 동작한다. mode.ts 참고)
 */
export const PRACTICE_URL = "/?local=1";

interface Props {
  chain: ChainStatus;
  busy: boolean;
  onConnect: () => void;
  onSwitch: () => void;
}

/** 오늘 남은 판: 내 하루 한도와 모두 합친 한도 중 작은 쪽 */
export function playsLeft(chain: ChainStatus) {
  const globalLeft = Math.max(0, chain.global.limit - chain.global.used);
  return Math.min(Math.max(0, chain.daily.limit - chain.daily.used), globalLeft);
}

/** 조작판 가운데 남은 판 수 (첫 화면에서 보이게) */
export function PlaysLeft({ chain }: { chain: ChainStatus }) {
  const left = playsLeft(chain);
  return (
    // 휴대폰 조작판은 좁아서 숫자 위, 설명 아래로 쌓는다
    <p className="flex flex-col items-center text-center text-cream" aria-live="polite">
      {/* 0일 때 분홍은 빨간 조작판 위에서 대비가 2.4:1이라 크림 글자로 */}
      {/* 화면 읽기 프로그램에는 한 문장으로. 보이는 숫자·라벨은 읽지 않게 */}
      <span className="sr-only">{left === 0 ? "오늘은 남은 판이 없어요" : `오늘 ${left}판 남음`}</span>
      <span className={`font-display text-[clamp(24px,5cqw,30px)] leading-none tabular-nums ${left === 0 ? "text-cream" : "text-marquee"}`} aria-hidden>
        {left}
      </span>
      <span className="mt-1 whitespace-nowrap text-[13px] font-bold leading-none" aria-hidden>
        {left === 0 ? "오늘은 끝" : "오늘 남은 판"}
      </span>
    </p>
  );
}

/** 사이드바: 오늘 남은 판 + 천장(children). 지갑은 페이지 위 WalletChip */
export function ChainPanel({ chain, children }: { chain: ChainStatus; children?: ReactNode }) {
  const { used, limit } = chain.daily;
  const global = chain.global;
  const globalLeft = Math.max(0, global.limit - global.used);
  const left = playsLeft(chain);
  const globalBinds = globalLeft < limit - used;

  return (
    <section aria-labelledby="chain-h" className="chain-panel bg-panel p-5 sm:p-6">
      <div className="chain-panel-cols">
      <div>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="chain-h" className="text-[20px] font-extrabold leading-tight text-cream">
          오늘의 플레이
        </h2>
        <p className="text-[16px] text-cream tabular-nums">
          {used} / {limit}
        </p>
      </div>
      <p className={`mt-3 font-display text-[34px] leading-none ${left === 0 ? "text-alert" : "text-marquee"}`}>
        {left === 0 ? "오늘은 끝" : `${left}판 남음`}
      </p>
      <Meter value={used} max={limit} label="오늘 사용한 판" />
      <p className="mt-4 text-[15px] leading-relaxed text-cream/80">
        하루 {limit}판, {DAILY_RESET_LABEL}
      </p>
      {/* 뽑기 값은 없지만 play() 트랜잭션에 가스비가 든다 */}
      <p className="mt-1 text-[15px] leading-relaxed text-cream/80">
        한 판마다 가스비로 테스트 ETH가 조금 들어요 (실제 돈 아님)
        {chain.networkName === "Sepolia" && (
          <>
            {" "}
            <a href={SEPOLIA_FAUCET} target="_blank" rel="noreferrer" className="progress-link font-bold whitespace-nowrap">
              Sepolia ETH 받기 ↗
            </a>
          </>
        )}
      </p>
      <p className={`mt-1 text-[15px] leading-relaxed tabular-nums ${globalBinds ? "font-bold text-marquee" : "text-cream/80"}`}>
        {global.limit === 0
          ? "지금은 모든 플레이가 잠시 멈춰 있어요"
          : globalLeft === 0
            ? `오늘 전체 판이 다 찼어요 (모두 합쳐 ${global.limit}판)`
            : `모두 합쳐 오늘 ${global.used} / ${global.limit}판`}
      </p>
      </div>

      {children}
      </div>

    </section>
  );
}

export type GateKind = "no-wallet" | "connect" | "network" | "limit" | "global-limit";

/** 체인 모드에서 기계가 잠긴 이유. 없으면 null */
export function gateKind(chain: ChainStatus | undefined, playing: boolean): GateKind | null {
  if (!chain) return null;
  if (!chain.walletAvailable) return "no-wallet";
  if (!chain.account) return "connect";
  if (chain.wrongNetwork) return "network";
  // 마지막 판이 진행 중이면 끝날 때까지 기다렸다가 보여준다
  if (chain.daily.used >= chain.daily.limit && !playing) return "limit";
  if (chain.global.used >= chain.global.limit && !playing) return "global-limit";
  return null;
}

/** 유리창 위 안내: 잠긴 이유와 푸는 방법 */
export function ChainGate({ kind, chain }: { kind: GateKind; chain: ChainStatus }) {
  switch (kind) {
    case "no-wallet":
      // 지갑 없는 방문자(휴대폰 대부분)는 설치보다 먼저 해 보는 길을 앞에 둔다
      return (
        <GlassNotice
          title="지갑이 필요해요"
          // 휴대폰 유리창 높이에 맞게 두 줄 안쪽으로 (길면 위아래가 잘린다)
          body="지갑이 없다면 연습 모드로 먼저 해 보세요. NFT는 남지 않아요."
          action={{ label: "연습 모드로 해보기", href: PRACTICE_URL }}
          link={{ label: "MetaMask 받기", href: "https://metamask.io/download/", external: true }}
        />
      );
    case "connect":
      return (
        <GlassNotice
          title="지갑을 연결하세요"
          body={`아래 노란 버튼으로 연결하세요. 하루 ${chain.daily.limit}판, 가스비만 테스트 ETH로 내요.`}
          link={{ label: "연결 없이 연습 모드로", href: PRACTICE_URL }}
        />
      );
    case "network":
      return (
        <GlassNotice
          title={`${chain.networkName}로 바꿔 주세요`}
          body="지갑이 다른 네트워크에 연결돼 있어요. 아래 노란 버튼으로 바꿀 수 있어요."
        />
      );
    case "limit":
      return <GlassNotice title={`오늘 ${chain.daily.limit}판을 다 했어요`} body={`${DAILY_RESET_LABEL}됩니다. 그때 다시 만나요.`} />;
    case "global-limit":
      return chain.global.limit === 0 ? (
        <GlassNotice title="잠시 쉬는 중이에요" body="운영자가 새 판을 잠시 멈췄습니다. 이미 시작한 판은 그대로 결과가 나옵니다." />
      ) : (
        <GlassNotice
          title="오늘 전체 판이 다 찼어요"
          body={`모두 합쳐 하루 ${chain.global.limit}판까지예요. ${DAILY_RESET_LABEL}됩니다.`}
        />
      );
  }
}

/**
 * 내리기 버튼 자리에 두는 버튼: 지갑 연결 / 네트워크 전환.
 * 다른 잠금(한도 등)은 내리기 버튼을 그대로 꺼 둔다(null)
 */
export function GateAction({ kind, chain, busy, onConnect, onSwitch }: { kind: GateKind | null } & Props) {
  if (kind !== "connect" && kind !== "network") return null;
  const connect = kind === "connect";
  return (
    <button
      type="button"
      onClick={connect ? onConnect : onSwitch}
      disabled={busy}
      aria-label={connect ? "지갑 연결" : `${chain.networkName}로 전환`}
      className="arcade-btn arcade-btn-drop"
    >
      <span className="font-display text-[clamp(15px,3.4cqw,20px)] leading-[1.05]">
        {busy ? (
          "확인 중"
        ) : connect ? (
          <>
            지갑
            <br />
            연결
          </>
        ) : (
          // 네트워크 이름은 둥근 버튼에 넘쳐서 유리창 안내 제목에만 쓴다
          <>
            네트워크
            <br />
            전환
          </>
        )}
      </span>
    </button>
  );
}
