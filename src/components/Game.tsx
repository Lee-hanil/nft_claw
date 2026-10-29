"use client";

import { useCallback, useRef, useState } from "react";
import { getRates } from "@/lib/gacha/config";
import { nextPending, visibleState } from "@/lib/gacha/reveal";
import { localGachaService as service } from "@/lib/gacha/service";
import type { GachaState, OwnedPenguin } from "@/lib/gacha/types";
import { ClawMachine } from "./ClawMachine";
import { Collection } from "./Collection";
import { NftCardThumb } from "./NftCard";
import { PityMeter, RatesTable } from "./Panels";
import { PrizeReveal } from "./PrizeReveal";

const BULBS = 22;

export function Game() {
  // 이 컴포넌트는 브라우저에서만 렌더된다 (ClientGame 참고)
  const [state, setStateRaw] = useState<GachaState>(() => service.load());
  const [debug] = useState(() => new URLSearchParams(location.search).get("debug") === "1");
  // 컬렉션에서 다시 보는 카드
  const [replay, setReplay] = useState<OwnedPenguin | null>(null);
  // 집게가 출구까지 옮기는 중인 당첨 펭귄 (이 동안은 카드를 띄우지 않는다)
  const [inFlight, setInFlight] = useState<number | null>(null);
  // 뒤집혀 공개된 뒤 아직 닫지 않은 카드
  const [shown, setShown] = useState<OwnedPenguin | null>(null);
  // 공개 후 컬렉션에 새로 들어온 펭귄: NEW 표시 / 튀어나오는 애니메이션 대기
  const [fresh, setFresh] = useState<Set<number>>(() => new Set());
  const [toPop, setToPop] = useState<Set<number>>(() => new Set());
  const stateRef = useRef(state);
  const setState = useCallback((s: GachaState) => {
    stateRef.current = s;
    setStateRaw(s);
  }, []);
  const rates = getRates(debug);

  // 화면에는 공개된 것만 (천장·총 판 수도 공개 전 값)
  const view = visibleState(state);
  const pendingNow = nextPending(state);
  const live = shown ?? (pendingNow && pendingNow.serial !== inFlight ? pendingNow : null);
  const overlayOpen = !!(replay || live);

  const onGrab = useCallback(() => {
    const res = service.pull(stateRef.current, rates);
    if (res.owned) setInFlight(res.owned.serial);
    setState(res.state);
    return res.outcome;
  }, [rates, setState]);

  const onDelivered = useCallback(async () => {
    const pendingOwned = nextPending(stateRef.current);
    if (pendingOwned) await service.claimPrize(pendingOwned);
    setInFlight(null); // → 공개 대기 카드가 뜬다
  }, []);

  // 카드가 뒤집힌 순간: 공개 대기 해제 → 목록·도감·천장에 반영
  const onRevealed = useCallback(
    (owned: OwnedPenguin) => {
      setShown(owned);
      setState(service.reveal(stateRef.current, owned.serial));
      setFresh((f) => new Set(f).add(owned.serial));
      setToPop((f) => new Set(f).add(owned.serial));
    },
    [setState],
  );

  const openCard = (o: OwnedPenguin) => {
    setReplay(o);
    setFresh((f) => {
      const n = new Set(f);
      n.delete(o.serial);
      return n;
    });
  };
  const popped = (serial: number) =>
    setToPop((f) => {
      const n = new Set(f);
      n.delete(serial);
      return n;
    });

  const last = view.collection[0];

  return (
    <>
      {/* 카드 창이 열려 있으면 뒤 화면은 키보드·클릭 대상에서 제외 (포커스가 모달 밖으로 새지 않게) */}
      <div id="stage" inert={overlayOpen}>
      <main className="game-layout mx-auto max-w-[1360px] px-4 pb-20 pt-6 sm:px-8 lg:pt-8">
        {/* 기계 본체 */}
        <div className="cabinet @container bg-cabinet p-3 sm:p-5">
          <header className="marquee relative bg-marquee px-5 py-6 text-center sm:py-7">
            <div className="bulbs" aria-hidden>
              {Array.from({ length: BULBS }, (_, i) => (
                <span key={i} style={{ left: `${(i / (BULBS - 1)) * 100}%`, animationDelay: `${(i % 3) * 0.25}s` }} />
              ))}
            </div>
            <h1 className="font-display text-[clamp(36px,11cqw,84px)] leading-[0.9] tracking-[-0.02em] text-cabinet">NFT 인형뽑기</h1>
            <p className="mt-4 text-[17px] font-bold leading-snug text-ink-dark sm:text-[19px]">
              건져 올린 펭귄마다 16자리 DNA로 생김새가 정해집니다
            </p>
          </header>
          <div className="mt-3 sm:mt-5">
            <ClawMachine
              locked={overlayOpen || !!pendingNow}
              pityNext={service.willHitPity(state, rates)}
              onGrab={onGrab}
              onDelivered={onDelivered}
            />
          </div>
        </div>

        {/* 사이드 */}
        <aside className="game-side">
          <PityMeter count={view.pityCount} limit={rates.pityLimit} />
          <RatesTable rates={rates} debug={debug} />
          <section aria-labelledby="last-h" className="bg-panel p-5 sm:p-6">
            <h2 id="last-h" className="font-display text-[28px] leading-none text-cream">
              최근 획득
            </h2>
            {last ? (
              <button
                type="button"
                key={last.serial}
                className={`card-thumb mt-4 flex w-full items-center gap-4 text-left text-cream ${toPop.has(last.serial) && !overlayOpen ? "thumb-pop" : ""}`}
                aria-label={`최근 획득 펭귄 #${last.serial} 카드 크게 보기${fresh.has(last.serial) ? " (새로 획득)" : ""}`}
                onClick={() => openCard(last)}
              >
                <span className="relative block w-[88px] shrink-0">
                  <NftCardThumb owned={last} />
                  {fresh.has(last.serial) && (
                    <span className="new-badge" aria-hidden>
                      NEW
                    </span>
                  )}
                </span>
                <span className="text-[16px] leading-relaxed">
                  지금까지 {view.collection.length}마리 · 총 {view.totalPulls}판
                  <br />
                  <span className="font-bold text-marquee">카드 크게 보기</span>
                </span>
              </button>
            ) : (
              <p className="mt-4 text-[16px] leading-relaxed text-cream">
                아직 없습니다. 지금까지 {view.totalPulls}판.
              </p>
            )}
          </section>
          {debug && (
            <section aria-labelledby="dev-h" className="bg-pink p-5 text-ink-dark sm:p-6">
              <h2 id="dev-h" className="font-display text-[24px] leading-none">
                개발자 모드
              </h2>
              <p className="mt-2 text-[15px]">?debug=1 이 켜져 있어 확률이 올라가 있습니다.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="dev-btn" onClick={() => setState(service.setPity(state, rates.pityLimit - 1))}>
                  천장 직전으로
                </button>
                <button type="button" className="dev-btn" onClick={() => setState(service.reset())}>
                  전부 초기화
                </button>
              </div>
            </section>
          )}
        </aside>
      </main>

      <Collection
        collection={view.collection}
        totalPulls={view.totalPulls}
        fresh={fresh}
        pop={overlayOpen ? undefined : toPop}
        onPopped={popped}
        onOpen={openCard}
        onReset={() => setState(service.reset())}
      />
      </div>

      {replay ? (
        <PrizeReveal key={`replay-${replay.serial}`} owned={replay} replay onClose={() => setReplay(null)} />
      ) : live ? (
        // 공개 전(pending) → 공개 후(shown)로 바뀌어도 같은 key라 카드가 그대로 유지된다
        <PrizeReveal key={`live-${live.serial}`} owned={live} onRevealed={onRevealed} onClose={() => setShown(null)} />
      ) : null}
    </>
  );
}
