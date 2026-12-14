import { decodeDna } from "@/lib/dna/decode";
import { TRAIT_PARTS } from "@/lib/dna/traits";
import type { OwnedPenguin, Rarity } from "@/lib/gacha/types";
import { NftCardThumb } from "./NftCard";
import { traitStarLabel, traitStarText } from "./traitStars";
import { TraitPreview } from "./PenguinArt";
import { ProjectInfo } from "./ProjectInfo";

const SHOW_MAX = 120;

interface Props {
  collection: OwnedPenguin[];
  totalPulls: number;
  /** 공개 후 새로 들어온 펭귄 (NEW 표시) */
  fresh: Set<number>;
  /** 튀어나오는 애니메이션을 재생할 펭귄 (카드 연출이 닫힌 뒤에만 전달됨) */
  pop?: Set<number>;
  onPopped: (serial: number) => void;
  onOpen: (o: OwnedPenguin) => void;
  /** 지울 수 없는 저장소(체인)면 없음 → 버튼을 숨긴다 */
  onReset?: () => void;
  /** 체인 모드: 펭귄이 지갑에 기록된다 */
  onChain?: boolean;
}

export function Collection({ collection, totalPulls, fresh, pop, onPopped, onOpen, onReset, onChain }: Props) {
  // 부위별로 지금까지 나온 특성 id
  const found = new Map<string, Set<string>>(TRAIT_PARTS.map((p) => [p.key, new Set<string>()]));
  for (const o of collection) {
    const t = decodeDna(o.dna, o.rarity);
    for (const part of TRAIT_PARTS) found.get(part.key)!.add(t[part.key].id);
  }
  const totalVariants = TRAIT_PARTS.reduce((n, p) => n + p.variants.length, 0);
  const totalFound = [...found.values()].reduce((n, s) => n + s.size, 0);
  const byRarity = (r: Rarity) => collection.filter((o) => o.rarity === r).length;

  return (
    <section id="collection" aria-labelledby="col-h" className="text-cream">
      <div className="page pb-16 pt-8 sm:pb-24 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="col-h" className="text-[clamp(28px,4vw,40px)] font-extrabold leading-tight tracking-[-0.02em]">
            내 펭귄
          </h2>
          <p className="text-[18px] leading-relaxed">
            <strong className="font-display text-[40px] leading-none text-marquee">{collection.length}</strong>마리 · 총 {totalPulls}판
            <br />
            일반 {byRarity("common")} · 레어 {byRarity("rare")} · 전설 {byRarity("legendary")}
          </p>
        </div>

        {collection.length === 0 ? (
          // 빈 상태도 목록과 같은 폭·같은 칸: 펭귄이 들어올 자리를 실루엣으로 보여 준다
          <div className="mt-10 bg-panel p-5 sm:p-6">
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8" aria-hidden>
              {Array.from({ length: 8 }, (_, i) => (
                <li
                  key={i}
                  className={`meter-track aspect-[3/4] items-center justify-center p-3 ${i >= 5 ? "hidden lg:flex" : i >= 3 ? "hidden sm:flex" : "flex"}`}
                >
                  <TraitPreview part="body" variantId={TRAIT_PARTS[0].variants[0].id} found={false} className="h-full w-full opacity-70" />
                </li>
              ))}
            </ul>
            <p className="mt-5 max-w-[60ch] text-[18px] leading-relaxed">
              아직 뽑은 펭귄이 없습니다. 위 기계에서 집게를 내려 첫 펭귄을 건져 보세요. 뽑은 펭귄은{" "}
              {onChain ? "지갑에 NFT로 기록됩니다 (전송 불가)" : "이 브라우저에 저장됩니다"}.
            </p>
          </div>
        ) : (
          <ul className="mt-10 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8">
            {collection.slice(0, SHOW_MAX).map((o) => (
              <li key={o.serial} className={pop?.has(o.serial) ? "thumb-pop" : undefined} onAnimationEnd={(e) => e.target === e.currentTarget && onPopped(o.serial)}>
                <button
                  type="button"
                  onClick={() => onOpen(o)}
                  className="card-thumb relative block w-full"
                  aria-label={`펭귄 #${o.serial} 상세 카드 보기${fresh.has(o.serial) ? " (새로 획득)" : ""}`}
                >
                  <NftCardThumb owned={o} />
                  {fresh.has(o.serial) && (
                    <span className="new-badge" aria-hidden>
                      NEW
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {collection.length > SHOW_MAX && <p className="mt-3 text-[15px]">최근 {SHOW_MAX}마리만 보여줍니다.</p>}

        {/* 특성 도감: 미발견은 검은 실루엣, 발견하면 조명이 켜진 칸에 실제 파츠 */}
        <div className="mt-24">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h3 className="text-[clamp(28px,4vw,40px)] font-extrabold leading-tight tracking-[-0.02em]">특성 도감</h3>
            <p className="text-[18px] font-bold tabular-nums">
              {totalFound} / {totalVariants} 발견
            </p>
          </div>
          <p className="mt-3 text-[15px] leading-relaxed text-cream/80">특성 희귀도는 ★1(흔함)부터 ★5(가장 드묾)까지 별 개수로 표시합니다.</p>
          {/* 부위마다 접어 둔다: 다 펼치면 빈 도감만 휴대폰 화면 몇 장을 차지한다.
              2열에서 펼친 칸은 두 열을 다 쓴다. 한 칸만 커지면 같은 줄 옆 칸 아래가 비기 때문 (그리드는 줄 높이를 같이 씀) */}
          <div className="mt-8 grid items-start gap-x-10 gap-y-3 lg:grid-cols-2">
            {TRAIT_PARTS.map((part) => {
              const got = found.get(part.key)!;
              return (
                <details key={part.key} className="group bg-panel lg:open:col-span-2">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
                    <h4 className="text-[20px] font-extrabold">{part.label}</h4>
                    <span className="meter-track h-2 flex-1" aria-hidden>
                      <span className="block h-full bg-marquee" style={{ width: `${(got.size / part.variants.length) * 100}%` }} />
                    </span>
                    <span className="text-[15px] tabular-nums text-cream/80">
                      {got.size}/{part.variants.length}
                    </span>
                    <span className="w-5 text-center text-[26px] font-extrabold leading-none text-marquee" aria-hidden>
                      <span className="group-open:hidden">+</span>
                      <span className="hidden group-open:inline">−</span>
                    </span>
                  </summary>
                  <ul className="grid grid-cols-4 gap-2 px-4 pb-4 sm:grid-cols-5 sm:px-5 sm:pb-5 lg:grid-cols-10">
                    {part.variants.map((v) => {
                      const has = got.has(v.id);
                      return (
                        <li key={v.id} className="flex flex-col">
                          <div className={`dex-tile flex aspect-square items-center justify-center overflow-hidden p-1.5 ${has ? "bg-tile" : "bg-track"}`}>
                            <TraitPreview part={part.key} variantId={v.id} found={has} className="h-full w-full" />
                          </div>
                          <div className="flex min-h-[40px] flex-col gap-1 pt-1.5">
                            <span className={`truncate text-[13px] font-bold leading-tight ${has ? "" : "text-cream/50"}`}>
                              {has ? v.name : "미발견"}
                              <span className="sr-only">, {traitStarLabel(v.rarity)}</span>
                            </span>
                            <span className="self-start bg-cream px-1.5 text-[14px] font-bold leading-[20px] tabular-nums text-ink-dark" aria-hidden>
                              {traitStarText(v.rarity)}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              );
            })}
          </div>
        </div>

        <ProjectInfo onChain={!!onChain} />

        {onReset && (
          <div className="mt-16">
            <button
              type="button"
              onClick={() => confirm("모든 펭귄과 천장 기록을 지울까요?") && onReset()}
              className="-mx-2 min-h-11 px-2 text-[15px] font-bold underline underline-offset-4 hover:text-marquee"
            >
              기록 초기화
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
