"use client";

import type { PointerEvent } from "react";
import { decodeDna, formatDna, penguinName } from "@/lib/dna/decode";
import { TRAIT_PARTS, TRAIT_RARITY_LABEL, type TraitRarity } from "@/lib/dna/traits";
import { RARITY_LABEL } from "@/lib/gacha/config";
import type { OwnedPenguin, Rarity } from "@/lib/gacha/types";
import { PenguinArt } from "./PenguinArt";

const FRAME = {
  common: "bg-common text-ink-dark",
  rare: "bg-rare text-ink-dark",
  legendary: "bg-legend text-ink-dark card-legend",
} as const;

export const TRAIT_RARITY_BG: Record<TraitRarity, string> = {
  common: "bg-[#C9C1B2]",
  uncommon: "bg-common",
  rare: "bg-rare",
  epic: "bg-pink",
  legendary: "bg-legend",
};

/* 반짝임 별 위치 (카드 테두리 근처, %) */
const SPARKLES = {
  rare: [[4, 6], [92, 18], [8, 70], [90, 88]],
  legendary: [[5, 4], [90, 10], [94, 46], [6, 52], [12, 92], [86, 94]],
} as const;

/** 등급별 카드 효과: 레어 = 반짝이는 테두리, 전설 = 홀로그램 + 무지개 테두리 */
function CardFx({ rarity, small }: { rarity: Rarity; small?: boolean }) {
  if (rarity === "common") return null;
  const stars = small ? SPARKLES[rarity].slice(0, 2) : SPARKLES[rarity];
  return (
    <>
      {rarity === "legendary" && (
        <>
          <span className="fx-holo" aria-hidden />
          <span className="fx-glitter" aria-hidden />
        </>
      )}
      <span className={`fx-border ${rarity === "legendary" ? "fx-border-legend" : "fx-border-rare"} ${small ? "fx-border-sm" : ""}`} aria-hidden />
      {stars.map(([x, y], i) => (
        <span
          key={i}
          className={`sparkle ${small ? "sparkle-sm" : ""}`}
          style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.37}s` }}
          aria-hidden
        />
      ))}
    </>
  );
}

/** 상세 카드: 포인터 위치에 따라 기울고 홀로그램 빛이 따라 움직임 */
function tilt(e: PointerEvent<HTMLDivElement>) {
  if (e.pointerType !== "mouse") return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const px = (e.clientX - r.left) / r.width;
  const py = (e.clientY - r.top) / r.height;
  el.classList.add("is-tilting");
  el.style.setProperty("--mx", `${px * 100}%`);
  el.style.setProperty("--my", `${py * 100}%`);
  el.style.transform = `rotateY(${(px - 0.5) * 14}deg) rotateX(${(0.5 - py) * 14}deg)`;
}
function untilt(e: PointerEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  el.classList.remove("is-tilting");
  el.style.transform = "";
}

export const serialLabel = (n: number) => `#${String(n).padStart(4, "0")}`;

/** 연습(로컬) 모드에서 뽑은 카드: 토큰이 없다. 체인 카드는 늘 tokenId가 있다 */
export const isPractice = (owned: OwnedPenguin) => !owned.tokenId;

/** 연습 카드 도장 (그림 오른쪽 위) */
function PracticeStamp({ small }: { small?: boolean }) {
  return (
    <span className={`practice-stamp ${small ? "practice-stamp-sm" : ""}`} aria-hidden>
      연습
    </span>
  );
}

/** 상세 카드 앞면: 이름, DNA, 특성 8개와 희귀도 */
export function NftCardFront({ owned }: { owned: OwnedPenguin }) {
  const traits = decodeDna(owned.dna, owned.rarity);
  const name = penguinName(owned.dna, owned.rarity);
  const practice = isPractice(owned);
  return (
    <div
      className={`card-tilt relative flex h-full w-full flex-col overflow-hidden p-3 text-left ${FRAME[owned.rarity]} ${practice ? "card-practice" : ""}`}
      onPointerMove={tilt}
      onPointerLeave={untilt}
    >
      <CardFx rarity={owned.rarity} />
      <div className="relative z-[3] flex items-baseline justify-between px-0.5 pb-2">
        <span className="font-display text-[22px] leading-none">{RARITY_LABEL[owned.rarity]}</span>
        <span className="text-[14px] font-bold tabular-nums">{serialLabel(owned.serial)}</span>
      </div>
      <div className="relative">
        <PenguinArt dna={owned.dna} grade={owned.rarity} showBg className="aspect-[4/3] w-full" title={name} />
        {practice && <PracticeStamp />}
      </div>
      <p className="relative z-[3] mt-2.5 px-0.5 font-display text-[26px] leading-none">{name}</p>
      <p className="relative z-[3] mt-1.5 px-0.5 text-[13px] font-bold tabular-nums">DNA {formatDna(owned.dna)}</p>
      <dl className="relative z-[3] mt-2.5 grid grid-cols-2 gap-x-2 gap-y-1.5 bg-[rgb(255_255_255/0.55)] p-2">
        {TRAIT_PARTS.map((part) => {
          const tr = traits[part.key];
          return (
            <div key={part.key} className="min-w-0">
              <dt className="text-[12px] font-bold leading-tight opacity-75">{part.label}</dt>
              <dd className="flex items-center gap-1 text-[13px] font-bold leading-tight">
                <span className="truncate">{tr.name}</span>
                <span className={`shrink-0 px-1 text-[12px] leading-[17px] ${TRAIT_RARITY_BG[tr.rarity]}`}>{TRAIT_RARITY_LABEL[tr.rarity]}</span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="relative z-[3] mt-auto flex justify-between px-0.5 pt-2 text-[12px] font-bold">
        <span>{owned.pity ? "천장 보상" : "뽑기 획득"}</span>
        <span>{practice ? "연습 카드 · NFT 아님" : `토큰 ${owned.tokenId}`}</span>
      </p>
    </div>
  );
}

/** 컬렉션·사이드바용 작은 카드 */
export function NftCardThumb({ owned }: { owned: OwnedPenguin }) {
  const name = penguinName(owned.dna, owned.rarity);
  const practice = isPractice(owned);
  return (
    <div className={`relative flex h-full w-full flex-col overflow-hidden p-1.5 text-left ${FRAME[owned.rarity]} ${practice ? "card-practice card-practice-sm" : ""}`}>
      <CardFx rarity={owned.rarity} small />
      <div className="relative z-[3] flex items-baseline justify-between px-0.5 pb-1">
        <span className="font-display text-[13px] leading-none">{RARITY_LABEL[owned.rarity]}</span>
        <span className="text-[12px] font-bold tabular-nums">{serialLabel(owned.serial)}</span>
      </div>
      <div className="relative">
        <PenguinArt dna={owned.dna} grade={owned.rarity} showBg className="aspect-square w-full" />
        {practice && <PracticeStamp small />}
      </div>
      <p className="relative z-[3] truncate px-0.5 pt-1 text-[12px] font-extrabold leading-tight">{name}</p>
    </div>
  );
}

export function NftCardBack({ practice }: { practice?: boolean }) {
  return (
    <div className={`card-back flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-marquee ${practice ? "bg-ink-dark" : "bg-cabinet"}`}>
      <div className="flex h-full w-full flex-col items-center justify-center bg-cabinet-deep">
        <p className="font-display text-[44px] leading-none">{practice ? "연습" : "NFT"}</p>
        <p className="font-display text-[28px] leading-none text-cream">Pengrab</p>
      </div>
    </div>
  );
}
