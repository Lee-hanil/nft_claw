"use client";

import dynamic from "next/dynamic";

// 게임은 localStorage·난수에 의존하므로 서버 프리렌더 없이 브라우저에서만 그린다
export const ClientGame = dynamic(() => import("./Game").then((m) => m.Game), {
  ssr: false,
  loading: () => (
    <p className="grid min-h-dvh place-items-center font-display text-[40px] text-marquee">NFT 인형뽑기</p>
  ),
});
