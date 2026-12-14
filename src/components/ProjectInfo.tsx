import { readChainConfig } from "@/lib/chain/config";

// 공개 저장소. 비공개로 돌리면 null로 바꿔 "소스 코드" 칸을 숨긴다 (비공개 주소는 방문자에게 404)
const REPO: string | null = "https://github.com/Lee-hanil/nft_claw";
const config = readChainConfig();

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** 페이지 끝: 이 기계가 어디서 어떻게 판정하는지 (컨트랙트·난수, 공개 저장소가 있으면 소스) */
export function ProjectInfo({ onChain }: { onChain: boolean }) {
  const addressUrl = config?.explorer ? `${config.explorer}/address/${config.address}` : null;
  return (
    <section aria-labelledby="info-h" className="mt-24 border-t-4 border-marquee pt-8">
      <h2 id="info-h" className="text-[clamp(28px,4vw,40px)] font-extrabold leading-tight tracking-[-0.02em] text-cream">
        판정은 컨트랙트가 합니다
      </h2>
      <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed text-cream">
        내리기를 누르면 컨트랙트가 Chainlink VRF에 난수를 요청하고, 콜백으로 받은 난수 3개로 집게 성공·등급·DNA를 정합니다. 화면은 그 결과를
        보여줄 뿐입니다.{!onChain && " 지금 보는 연습 모드는 브라우저 안에서 흉내 낸 결과입니다."}
      </p>
      <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-6 text-[16px] lg:grid-cols-4">
        <div>
          <dt className="text-[14px] text-cream/75">네트워크</dt>
          <dd className="mt-1 font-bold">{config ? `${config.chain.name}${config.chain.testnet ? " 테스트넷" : ""}` : "연습 모드 (체인 없음)"}</dd>
        </div>
        {config && (
          <div>
            <dt className="text-[14px] text-cream/75">컨트랙트</dt>
            <dd className="mt-1 font-bold tabular-nums">
              {addressUrl ? (
                <a href={addressUrl} target="_blank" rel="noreferrer" className="progress-link inline-flex min-h-11 items-center" title={config.address}>
                  {short(config.address)} ↗
                </a>
              ) : (
                <span title={config.address}>{short(config.address)}</span>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-[14px] text-cream/75">난수</dt>
          <dd className="mt-1 font-bold">Chainlink VRF v2.5</dd>
        </div>
        {REPO && (
          <div>
            <dt className="text-[14px] text-cream/75">소스 코드</dt>
            <dd className="mt-1 font-bold">
              <a href={REPO} target="_blank" rel="noreferrer" className="progress-link inline-flex min-h-11 items-center">
                GitHub ↗
              </a>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
