"use client";

interface Props {
  /** 개발자 모드(?debug=1, 개발 빌드만): 확률이 올라가 있다 */
  debug: boolean;
  /** 컨트랙트가 설정돼 있어 실제로 뽑을 수 있는가 (?local=1로 들어온 경우) */
  chainAvailable: boolean;
}

/** 로컬(연습) 모드에서 화면 맨 위에 늘 붙어 있는 띠 */
export function PracticeBanner({ debug, chainAvailable }: Props) {
  return (
    <aside aria-label="연습 모드 안내" className="practice-banner bg-alert text-ink-dark">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-2.5 sm:px-8">
        <p className="text-[17px] font-extrabold leading-tight sm:text-[18px]">연습 모드 · NFT가 아니에요</p>
        <p className="hidden text-[15px] font-bold leading-snug sm:block">
          {debug ? "개발자 모드라 확률이 올라가 있어요. " : ""}뽑은 펭귄은 이 브라우저에만 저장됩니다.
        </p>
        {chainAvailable && (
          // 서비스는 처음 열 때 한 번 정해지므로 클라이언트 이동(Link)이 아니라 새로 불러와야 한다
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/" className="practice-banner-link ml-auto text-[15px] font-extrabold">
            실제 NFT로 뽑기
          </a>
        )}
      </div>
    </aside>
  );
}
