"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { penguinName } from "@/lib/dna/decode";
import { RARITY_LABEL } from "@/lib/gacha/config";
import type { OwnedPenguin } from "@/lib/gacha/types";
import { Confetti } from "./Confetti";
import { isPractice, NftCardBack, NftCardFront } from "./NftCard";

const CONFETTI = {
  common: { colors: ["#7BD77A", "#FFF4DC", "#FFCC1F"], count: 70, stream: 0 },
  rare: { colors: ["#2FC6F2", "#FF4F9A", "#FFF4DC", "#B6FF3B"], count: 160, stream: 0 },
  legendary: { colors: ["#FFC21A", "#FFE04A", "#E8590C", "#FFF4DC", "#D42A20"], count: 320, stream: 4 },
} as const;

/** 카드가 뒤집히기 전 뜸 들이는 시간 */
const SUSPENSE = { common: 500, rare: 1100, legendary: 2200 } as const;

interface Props {
  owned: OwnedPenguin;
  /** 컬렉션에서 다시 볼 때: 이미 뒤집힌 상태, 연출 없음 */
  replay?: boolean;
  /** 카드가 뒤집혀 공개된 순간 (이때 컬렉션·천장 등에 반영) */
  onRevealed?: (owned: OwnedPenguin) => void;
  onClose: () => void;
  /** 블록 탐색기의 토큰 페이지 (체인 모드) */
  tokenLink?: string | null;
}

export function PrizeReveal({ owned, replay, onRevealed, onClose, tokenLink }: Props) {
  const [flipped, setFlipped] = useState(!!replay);
  const closeRef = useRef<HTMLButtonElement>(null);
  const name = penguinName(owned.dna, owned.rarity);
  const r = owned.rarity;

  // 뒤집기는 타이머·클릭·키보드 어디서 오든 한 번만, 그 순간 공개를 알린다
  const flippedRef = useRef(!!replay);
  const flip = useCallback(() => {
    if (flippedRef.current) return;
    flippedRef.current = true;
    setFlipped(true);
    onRevealed?.(owned);
  }, [onRevealed, owned]);

  useEffect(() => {
    if (replay) return;
    const id = setTimeout(flip, SUSPENSE[r]);
    return () => clearTimeout(id);
  }, [r, replay, flip]);

  useEffect(() => {
    if (flipped) closeRef.current?.focus();
  }, [flipped]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (flipped) onClose();
        else flip();
      }
      if ((e.key === "Enter" || e.code === "Space") && !flipped) {
        e.preventDefault();
        flip();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [flipped, flip, onClose]);

  // 레어 이상: 뒤의 게임 화면 흔들기 (html에 걸면 fixed 오버레이 기준이 틀어지므로 #stage에만)
  useEffect(() => {
    const stage = document.getElementById("stage");
    if (replay || !flipped || r === "common" || !stage) return;
    const cls = r === "legendary" ? "quake-hard" : "quake";
    stage.classList.add(cls);
    const id = setTimeout(() => stage.classList.remove(cls), r === "legendary" ? 1600 : 500);
    return () => {
      clearTimeout(id);
      stage.classList.remove(cls);
    };
  }, [flipped, r, replay]);

  const fx = !replay && flipped;
  const Wrap = flipped ? "div" : "button";

  return (
    <div
      className={`fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden ${
        fx && r === "legendary" ? "strobe quake-hard" : fx && r === "rare" ? "bg-stage-rare/95" : "bg-stage/92"
      }`}
      role="dialog"
      aria-modal="true"
      // 뒤집기 전에 등급·이름을 읽어 주면 결과가 미리 드러난다
      aria-label={flipped || replay ? `${RARITY_LABEL[r]} ${name} 획득` : "카드 공개"}
      onClick={(e) => (e.target as HTMLElement).dataset.backdrop && flipped && onClose()}
      data-backdrop="1"
    >
      {fx && r !== "common" && <div className={`rays ${r === "legendary" ? "rays-legend" : "rays-rare"}`} aria-hidden />}
      {fx && <div className={`flash flash-${r}`} aria-hidden />}

      {fx && r === "legendary" && (
        <>
          <div className="ticker top-0" aria-hidden>
            <div className="ticker-track">{"전설 등장 · 0.1% · 황금 크라운 · ".repeat(12)}</div>
          </div>
          <div className="ticker ticker-rev bottom-0" aria-hidden>
            <div className="ticker-track">{"LEGENDARY · 전설 등장 · ".repeat(14)}</div>
          </div>
        </>
      )}

      <div data-backdrop="1" className="flex min-h-full flex-col items-center justify-center px-4 py-16">
      {/* 뒤집은 뒤에 결과를 읽어 준다 (창 이름은 이미 읽힌 뒤라 바뀌어도 다시 읽지 않는다) */}
      <p className="sr-only" role="status">
        {flipped && !replay ? `${RARITY_LABEL[r]} ${name} 획득` : ""}
      </p>
      {!flipped && (
        <p className="relative z-10 mb-5 font-display text-[clamp(28px,5vw,48px)] leading-none text-cream">
          {r === "legendary" ? "…뭔가 이상하다" : r === "rare" ? "두근두근" : "무엇이 나왔을까"}
        </p>
      )}
      {flipped && !replay && (
        <h2
          className={`reveal-title relative z-10 mb-5 text-center font-display leading-none ${
            r === "legendary"
              ? "bg-ink-dark px-6 py-3 text-[clamp(40px,7vw,84px)] text-grade-legend"
              : r === "rare"
                ? "text-[clamp(36px,5vw,64px)] text-grade-rare"
                : "text-[clamp(32px,4vw,44px)] text-grade-common"
          }`}
        >
          {r === "legendary" ? "전설 등장!" : r === "rare" ? "레어 획득!" : "획득!"}
        </h2>
      )}

      {/* 뒤집기 전에는 버튼, 뒤집힌 뒤에는 카드 내용을 그대로 읽을 수 있게 div */}
      <Wrap
        {...(flipped ? {} : { type: "button" as const, onClick: flip, "aria-label": "카드 뒤집기" })}
        className={`card-wrap relative z-10 w-[min(340px,calc(100vw_-_32px),calc((100dvh_-_230px)*0.6))] ${!flipped ? `card-wait card-wait-${r}` : ""}`}
      >
        <div className={`card-inner ${flipped ? "is-flipped" : ""} ${replay ? "no-anim" : ""}`}>
          <div className="card-face card-face-back">
            <NftCardBack practice={isPractice(owned)} />
          </div>
          <div className="card-face card-face-front">
            <NftCardFront owned={owned} />
          </div>
        </div>
      </Wrap>

      {flipped && (
        <div className="relative z-10 mt-6 flex flex-col items-center gap-3">
          <button ref={closeRef} type="button" onClick={onClose} className="arcade-btn arcade-btn-wide">
            {replay ? "닫기" : "한 판 더"}
          </button>
          {tokenLink && (
            <a href={tokenLink} target="_blank" rel="noreferrer" className="progress-link text-[15px] font-bold">
              Etherscan에서 토큰 보기 ↗
            </a>
          )}
        </div>
      )}

      </div>
      {fx && <Confetti {...CONFETTI[r]} />}
    </div>
  );
}
