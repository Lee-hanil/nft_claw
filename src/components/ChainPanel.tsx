"use client";

import type { ChainStatus } from "@/lib/gacha/types";
import { GlassNotice, SEPOLIA_FAUCET } from "./ClaimStatus";

/** 하루 한도는 UTC 0시에 초기화 = 한국시간 오전 9시 */
export const DAILY_RESET_LABEL = "매일 오전 9시(한국시간) 초기화";

/**
 * 연습(로컬) 모드 주소. 서비스는 화면을 처음 열 때 정해지므로 Link가 아니라 <a>로 새로 불러온다
 * (배포 빌드에서도 ?local=1은 동작한다. mode.ts 참고)
 */
export const PRACTICE_URL = "/?local=1";

const short =(a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

interface Props {
  chain: ChainStatus;
  busy: boolean;
  onConnect: () => void;
  onSwitch: () => void;
}

/** 사이드바: 지갑 + 오늘 남은 판 */
export function ChainPanel({ chain, busy, onConnect, onSwitch }: Props) {
  const { used, limit } = chain.daily;
  const global = chain.global;
  const globalLeft = Math.max(0, global.limit - global.used);
  // 남은 판은 내 한도와 전체 한도 중 작은 쪽
  const left = Math.min(Math.max(0, limit - used), globalLeft);
  const globalBinds = globalLeft < limit - used;
  const ratio = limit ? Math.min(1, used / limit) : 1;
  const addressLink = chain.account && chain.explorer ? `${chain.explorer}/address/${chain.account}` : null;

  return (
    <section aria-labelledby="chain-h" className="bg-panel p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="chain-h" className="font-display text-[28px] leading-none text-cream">
          오늘의 플레이
        </h2>
        <p className="text-[16px] text-cream tabular-nums">
          {used} / {limit}
        </p>
      </div>
      <p className={`mt-3 font-display text-[34px] leading-none ${left === 0 ? "text-pink" : "text-marquee"}`}>
        {left === 0 ? "오늘은 끝" : `${left}판 남음`}
      </p>
      <div
        className="mt-4 h-4 w-full bg-[#2A2530]"
        role="progressbar"
        aria-label="오늘 사용한 판"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
      >
        <div className="h-full bg-marquee" style={{ width: `${ratio * 100}%`, transition: "width .4s" }} />
      </div>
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

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 bg-[#2A2530] px-4 py-3 text-[15px] text-cream">
        {!chain.walletAvailable ? (
          <>
            <span>브라우저 지갑이 없습니다</span>
            <a href={PRACTICE_URL} className="progress-link font-bold">
              연습 모드로 해보기
            </a>
          </>
        ) : !chain.account ? (
          <>
            <span>지갑이 연결되지 않았습니다</span>
            {/* 큰 버튼은 유리창 안내에 하나만. 여기는 같은 동작을 글자 링크로 */}
            <button type="button" className="progress-link min-h-11 font-bold disabled:opacity-60" onClick={onConnect} disabled={busy}>
              지갑 연결
            </button>
          </>
        ) : (
          <>
            <span className="tabular-nums">
              {addressLink ? (
                <a href={addressLink} target="_blank" rel="noreferrer" className="progress-link">
                  {short(chain.account)}
                </a>
              ) : (
                short(chain.account)
              )}{" "}
              ·{" "}
              {/* networkName은 이 앱이 쓰는 네트워크라, 지갑이 다른 곳에 있으면 그 이름을 붙이지 않는다 */}
              {chain.wrongNetwork ? <span className="font-bold text-pink">다른 네트워크</span> : chain.networkName}
            </span>
            {chain.wrongNetwork && (
              <button type="button" className="progress-link min-h-11 font-bold disabled:opacity-60" onClick={onSwitch} disabled={busy}>
                {chain.networkName}로 전환
              </button>
            )}
          </>
        )}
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
export function ChainGate({ kind, chain, busy, onConnect, onSwitch }: { kind: GateKind } & Props) {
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
          body={`하루 ${chain.daily.limit}판, 가스비만 테스트 ETH로 내요. 뽑은 펭귄은 NFT로 남아요.`}
          action={{ label: "지갑 연결", onClick: onConnect, disabled: busy }}
          link={{ label: "연결 없이 연습 모드로", href: PRACTICE_URL }}
        />
      );
    case "network":
      return (
        <GlassNotice
          title={`${chain.networkName}로 바꿔 주세요`}
          body="지갑이 다른 네트워크에 연결돼 있습니다."
          action={{ label: `${chain.networkName}로 전환`, onClick: onSwitch, disabled: busy }}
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
