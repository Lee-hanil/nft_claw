"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readChainConfig, tokenUrl } from "@/lib/chain/config";
import { injectedWallet } from "@/lib/chain/wallet";
import { createChainGachaService } from "@/lib/gacha/chainService";
import { TRAIT_PARTS } from "@/lib/dna/traits";
import { getRates } from "@/lib/gacha/config";
import { IS_DEV_BUILD, pickMode } from "@/lib/gacha/mode";
import { type GachaError, toGachaError } from "@/lib/gacha/errors";
import { nextPending, visibleState } from "@/lib/gacha/reveal";
import { createLocalGachaService, type GachaService, type PullResult } from "@/lib/gacha/service";
import type { GachaState, OwnedPenguin, PullOutcome, PullProgress } from "@/lib/gacha/types";
import { ChainGate, ChainPanel, GateAction, gateKind, PlaysLeft } from "./ChainPanel";
import { ClaimStatus, type ClaimView, InfoNotice, PullErrorNotice } from "./ClaimStatus";
import { ClawMachine } from "./ClawMachine";
import { Collection } from "./Collection";
import { NftCardThumb } from "./NftCard";
import { TraitPreview } from "./PenguinArt";
import { WalletChip } from "./WalletChip";
import { PityMeter, RatesTable } from "./Panels";
import { PracticeBanner } from "./PracticeBanner";
import { mergeProgress, PlayProgress, PlayProgressCompact, type ProgressView } from "./PlayProgress";
import { PrizeReveal } from "./PrizeReveal";

const BULBS = 22;

/** 기계와 사이드바가 나란히 놓이는 폭 (globals.css의 .game-layout과 같은 값) */
const WIDE = "(min-width: 1100px)";
const subscribeWide = (onChange: () => void) => {
  const m = matchMedia(WIDE);
  m.addEventListener("change", onChange);
  return () => m.removeEventListener("change", onChange);
};
const isWide = () => matchMedia(WIDE).matches;

/** 모드 판단은 pickMode (?debug=1은 개발 빌드에서만) */
function createService(): { debug: boolean; onChain: boolean; chainAvailable: boolean; service: GachaService } {
  const config = readChainConfig();
  const { debug, onChain } = pickMode({ search: location.search, hasChainConfig: !!config, devBuild: IS_DEV_BUILD });
  if (config && onChain) {
    return { debug, onChain: true, chainAvailable: true, service: createChainGachaService({ config, wallet: injectedWallet() }) };
  }
  // 개발자 모드는 체인처럼 응답을 조금 늦춰 진행 단계·재시도 화면을 볼 수 있게 한다
  return { debug, onChain: false, chainAvailable: !!config, service: createLocalGachaService(getRates(debug), { latencyMs: debug ? 700 : 0 }) };
}

/** 진행 중인 소유권 확정 (serial별) */
type Claim = { serial: number } & ClaimView;

export function Game() {
  // 이 컴포넌트는 브라우저에서만 렌더된다 (ClientGame 참고)
  const [{ debug, onChain, chainAvailable, service }] = useState(createService);
  const rates = service.rates;
  const [state, setStateRaw] = useState<GachaState | null>(null);
  const [loadError, setLoadError] = useState<GachaError | null>(null);
  // 컬렉션에서 다시 보는 카드
  const [replay, setReplay] = useState<OwnedPenguin | null>(null);
  // 집게가 출구까지 옮기는 중인 당첨 펭귄 (이 동안은 확정 패널을 띄우지 않는다)
  const [inFlight, setInFlight] = useState<number | null>(null);
  const [claim, setClaim] = useState<Claim | null>(null);
  const [pullError, setPullError] = useState<GachaError | null>(null);
  const [resuming, setResuming] = useState(false);
  const [info, setInfo] = useState("");
  // 뒤집혀 공개된 뒤 아직 닫지 않은 카드
  const [shown, setShown] = useState<OwnedPenguin | null>(null);
  // 공개 후 컬렉션에 새로 들어온 펭귄: NEW 표시 / 튀어나오는 애니메이션 대기
  const [fresh, setFresh] = useState<Set<number>>(() => new Set());
  const [toPop, setToPop] = useState<Set<number>>(() => new Set());
  const [devNote, setDevNote] = useState("");
  // 이번 판 진행 단계 (체인·개발자 모드에서 기계 아래에 표시)
  const [progress, setProgress] = useState<ProgressView | null>(null);
  const onProgress = useCallback((p: PullProgress) => setProgress((prev) => mergeProgress(prev, p)), []);
  const markRevealed = useCallback((result: "win" | "miss") => setProgress((prev) => prev && { ...prev, stage: "revealed", result }), []);
  const [walletBusy, setWalletBusy] = useState(false);
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false);
  const stateRef = useRef<GachaState | null>(null);
  const setState = useCallback((s: GachaState) => {
    stateRef.current = s;
    setStateRaw(s);
  }, []);

  // 소유권 확정. 실패해도 당첨은 저장돼 있으므로 같은 serial로 다시 부르면 된다
  const runClaim = useCallback(
    async (serial: number) => {
      setClaim({ serial, status: "running" });
      try {
        setState(await service.claimPrize(serial));
        setClaim(null);
      } catch (e) {
        setClaim({ serial, status: "failed", error: toGachaError(e) });
      }
    },
    [service, setState],
  );

  // 늦게 도착한 결과 반영: 당첨이면 바로 소유권 확정으로 이어진다
  const applyResumed = useCallback(
    (res: PullResult | null) => {
      setPullError(null);
      if (!res) return;
      setState(res.state);
      if (res.owned) runClaim(res.owned.serial);
      else {
        setInfo("기다리던 판의 결과가 도착했어요. 아쉽게도 놓쳤습니다.");
        markRevealed("miss");
      }
    },
    [markRevealed, runClaim, setState],
  );

  // timeout 뒤 [결과 확인]
  const resume = useCallback(async () => {
    setResuming(true);
    try {
      applyResumed(await service.resumePull(onProgress));
    } catch (e) {
      setPullError(toGachaError(e));
    } finally {
      setResuming(false);
    }
  }, [applyResumed, onProgress, service]);

  const onLoaded = useCallback(
    (s: GachaState) => {
      setLoadError(null);
      setState(s);
      // 새로고침 등으로 확정이 끊긴 당첨이 있으면 이어서 확정
      const p = nextPending(s);
      if (p && !p.claimed) runClaim(p.owned.serial);
      // 결과를 못 받고 끝난 요청이 있으면 이어서 기다린다 (체인: inFlightRequest)
      else service.resumePull(onProgress).then(applyResumed, (e) => setPullError(toGachaError(e)));
    },
    [applyResumed, onProgress, runClaim, service, setState],
  );
  const load = useCallback(() => {
    service.load().then(onLoaded, (e) => setLoadError(toGachaError(e)));
  }, [onLoaded, service]);

  useEffect(load, [load]);
  // 다른 탭에서 뽑거나 초기화하면 이 탭 화면도 맞춘다
  useEffect(() => service.subscribe(setState), [service, setState]);

  const onGrab = useCallback(async (onStage: (p: PullProgress) => void) => {
    setPullError(null);
    setInfo("");
    setProgress({ stage: "signing" });
    try {
      // 진행 단계는 아래 패널과 집게 동작 양쪽으로
      const res = await service.pull((p) => {
        onProgress(p);
        onStage(p);
      });
      if (res.owned) setInFlight(res.owned.serial);
      setState(res.state);
      return res.outcome;
    } catch (e) {
      const err = toGachaError(e);
      setPullError(err);
      // 결과 대기 초과면 진행 상황(트랜잭션 링크)을 남겨 둔다
      if (err.code !== "timeout") setProgress(null);
      throw err;
    }
  }, [onProgress, service, setState]);

  // 실패 연출이 끝나면 "공개" 단계 완료 (당첨은 카드가 뒤집힐 때)
  const onFinish = useCallback((outcome?: PullOutcome) => outcome?.kind === "miss" && markRevealed("miss"), [markRevealed]);

  const runWallet = useCallback(
    async (fn: () => Promise<GachaState>) => {
      setWalletBusy(true);
      setPullError(null);
      try {
        setState(await fn());
      } catch (e) {
        setPullError(toGachaError(e));
      } finally {
        setWalletBusy(false);
      }
    },
    [setState],
  );
  const connectWallet = useCallback(() => runWallet(service.wallet!.connect), [runWallet, service]);
  const switchNetwork = useCallback(() => runWallet(service.wallet!.switchNetwork), [runWallet, service]);

  const onDelivered = useCallback(() => {
    const p = stateRef.current && nextPending(stateRef.current);
    setInFlight(null);
    if (p && !p.claimed) runClaim(p.owned.serial); // 확정되면 → 공개 대기 카드가 뜬다
  }, [runClaim]);

  // 카드가 뒤집힌 순간: 공개 대기 해제 → 목록·도감·천장에 반영
  const onRevealed = useCallback(
    (owned: OwnedPenguin) => {
      setShown(owned);
      markRevealed("win");
      service.reveal(owned.serial).then(setState, () => {});
      setFresh((f) => new Set(f).add(owned.serial));
      setToPop((f) => new Set(f).add(owned.serial));
    },
    [markRevealed, service, setState],
  );

  const reset = useCallback(async () => {
    if (!service.reset) return;
    setState(await service.reset());
    setClaim(null);
    setShown(null);
    setPullError(null);
    setInfo("");
    setFresh(new Set());
    setToPop(new Set());
    setProgress(null);
  }, [service, setState]);
  const canReset = !!service.reset;

  if (!state) {
    return (
      <div className="grid min-h-dvh place-items-center px-4 text-center">
        {loadError ? (
          <div role="alert">
            <p className="text-[28px] font-extrabold leading-tight text-cream">불러오지 못했어요</p>
            <button type="button" onClick={load} className="arcade-btn arcade-btn-wide mt-6">
              다시 시도
            </button>
          </div>
        ) : (
          <p className="font-display text-[40px] text-marquee">Pengrab</p>
        )}
      </div>
    );
  }

  // 화면에는 공개된 것만 (천장·총 판 수도 공개 전 값)
  const view = visibleState(state);
  const pending = nextPending(state);
  const live = shown ?? (pending?.claimed ? pending.owned : null);
  const overlayOpen = !!(replay || live);
  // 확정 안 된 당첨: 집게가 옮기는 중이 아니면 확정 상태를 유리창 위에 띄운다
  const unclaimed = pending && !pending.claimed && pending.owned.serial !== inFlight ? pending.owned.serial : null;
  const claimView: ClaimView = claim && claim.serial === unclaimed ? claim : { status: "idle" };

  // 체인 모드에서 기계가 잠긴 이유 (지갑·네트워크·하루 한도)
  const chain = state.chain;
  const playing = (!!progress && progress.stage !== "revealed") || !!pending;
  const gate = gateKind(chain, playing);
  const explorer = chain?.explorer ?? null;
  const linkFor = (o: OwnedPenguin) => (chain && o.tokenId ? tokenUrl(explorer, chain.contract, o.tokenId) : null);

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
  const progressPanel = (onChain || debug) && progress ? <PlayProgress progress={progress} explorer={explorer} /> : null;

  return (
    <>
      {!onChain && <PracticeBanner debug={debug} chainAvailable={chainAvailable} />}
      {/* 카드 창이 열려 있으면 뒤 화면은 키보드·클릭 대상에서 제외 (포커스가 모달 밖으로 새지 않게) */}
      <div id="stage" inert={overlayOpen}>
      {/* 지갑 칩: 페이지 오른쪽 위 한 곳에서 주소·네트워크를 본다 (체인 모드) */}
      {chain && (
        <div className="page flex justify-end pt-3">
          <WalletChip chain={chain} busy={walletBusy} onConnect={connectWallet} onSwitch={switchNetwork} />
        </div>
      )}
      <main className={`game-layout page pb-20 ${chain ? "pt-3" : "pt-6 lg:pt-8"}`}>
        {/* 기계 본체 */}
        <div className="cabinet @container bg-cabinet p-3 sm:p-5">
          <header className="marquee relative bg-marquee px-5 py-[26px] text-center">
            <div className="bulbs" aria-hidden>
              {Array.from({ length: BULBS }, (_, i) => (
                <span key={i} style={{ left: `${(i / (BULBS - 1)) * 100}%`, animationDelay: `${(i % 3) * 0.25}s` }} />
              ))}
            </div>
            <h1 className="font-display text-[clamp(36px,9cqw,64px)] leading-[0.9] tracking-[-0.02em] text-cabinet">Pengrab</h1>
            <p className="mt-2 text-[16px] font-bold leading-snug text-ink-dark sm:text-[18px]">조작할 수 없는 펭귄 뽑기</p>
            {/* 체인 모드에서만: 연습 모드는 브라우저가 흉내 내는 것이라 VRF 판정이 아니다 */}
            {onChain && chain && (
              <p className="mt-1 text-[14px] font-bold leading-snug text-cabinet-deep sm:text-[15px]">
                {chain.networkName === "Foundry" ? "로컬 체인" : `${chain.networkName} 테스트넷`} · Chainlink VRF로 판정
              </p>
            )}
          </header>
          <div className="mt-3 sm:mt-4">
            <ClawMachine
              // 결과를 기다리는 요청이 있으면 새로 뽑지 않는다 (컨트랙트도 주소당 요청 하나)
              locked={overlayOpen || !!pending || pullError?.code === "timeout" || !!gate}
              pityNext={service.willHitPity(state)}
              onGrab={onGrab}
              onDelivered={onDelivered}
              onFinish={onFinish}
              status={(onChain || debug) && playing && progress ? <PlayProgressCompact progress={progress} /> : null}
              counter={chain ? <PlaysLeft chain={chain} /> : null}
              action={
                chain && (gate === "connect" || gate === "network") && !overlayOpen && !pending ? (
                  <GateAction kind={gate} chain={chain} busy={walletBusy} onConnect={connectWallet} onSwitch={switchNetwork} />
                ) : null
              }
              // 유리창 위 안내는 하나만: 확정 > 요청 실패·지연 > 늦게 온 결과 > 잠긴 이유
              overlay={
                unclaimed !== null ? (
                  <ClaimStatus serial={unclaimed} claim={claimView} onRetry={() => runClaim(unclaimed)} />
                ) : pullError ? (
                  <PullErrorNotice error={pullError} onResume={resume} resuming={resuming} onDismiss={() => setPullError(null)} />
                ) : info ? (
                  <InfoNotice text={info} onDismiss={() => setInfo("")} />
                ) : gate && chain ? (
                  <ChainGate kind={gate} chain={chain} />
                ) : null
              }
            />
          </div>
          {!wide && progressPanel && <div className="mt-3">{progressPanel}</div>}
        </div>

        {/* 사이드 */}
        <aside className="game-side">
          {/* 넓은 화면: 기계 아래는 첫 화면 밖이므로 진행 기록(트랜잭션 링크)을 사이드바 맨 위에 */}
          {wide && progressPanel}
          {chain && (
            <ChainPanel chain={chain}>
              {/* 천장은 오늘의 플레이 카드 안에 (따로 두면 카드 높이가 들쭉날쭉) */}
              <PityMeter count={view.pityCount} limit={rates.pityLimit} embedded />
            </ChainPanel>
          )}
          {!chain && <PityMeter count={view.pityCount} limit={rates.pityLimit} />}
          <RatesTable rates={rates} debug={debug} />
          <section aria-labelledby="last-h" className="bg-panel p-5 sm:p-6">
            <h2 id="last-h" className="text-[20px] font-extrabold leading-tight text-cream">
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
              <>
                {/* 빈 칸 5개: 건진 펭귄이 여기에 쌓인다는 걸 보여 준다 (도감의 미발견 칸과 같은 실루엣) */}
                <ul className="mt-4 grid grid-cols-5 gap-2" aria-hidden>
                  {Array.from({ length: 5 }, (_, i) => (
                    <li key={i} className="meter-track flex aspect-[3/4] items-center justify-center p-1.5">
                      <TraitPreview part="body" variantId={TRAIT_PARTS[0].variants[0].id} found={false} className="h-full w-full opacity-70" />
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[16px] leading-relaxed text-cream">
                  {view.totalPulls === 0 ? "첫 펭귄을 건지면 여기에 나타나요." : `아직 못 건졌어요. 지금까지 ${view.totalPulls}판.`}
                </p>
              </>
            )}
          </section>
          {debug && service.dev && (
            <section aria-labelledby="dev-h" className="bg-alert p-5 text-ink-dark sm:p-6">
              <h2 id="dev-h" className="text-[20px] font-extrabold leading-tight">
                개발자 모드
              </h2>
              <p className="mt-2 text-[15px]">?debug=1 이 켜져 있어 확률이 올라가 있고, 응답이 0.7초 늦게 옵니다.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="dev-btn" onClick={() => setState(service.dev!.setPity(rates.pityLimit - 1))}>
                  천장 직전으로
                </button>
                <button
                  type="button"
                  className="dev-btn"
                  onClick={() => {
                    service.dev!.failNext("pull");
                    setDevNote("다음 뽑기 요청이 실패합니다.");
                  }}
                >
                  다음 뽑기 실패
                </button>
                <button
                  type="button"
                  className="dev-btn"
                  onClick={() => {
                    service.dev!.failNext("timeout");
                    setDevNote("다음 뽑기는 결과가 늦게 옵니다 (결과 확인으로 받기).");
                  }}
                >
                  다음 결과 지연
                </button>
                <button
                  type="button"
                  className="dev-btn"
                  onClick={() => {
                    service.dev!.failNext("claim");
                    setDevNote("다음 소유권 확정이 실패합니다.");
                  }}
                >
                  다음 확정 실패
                </button>
                {canReset && (
                  <button type="button" className="dev-btn" onClick={reset}>
                    전부 초기화
                  </button>
                )}
              </div>
              <p role="status" className="mt-3 min-h-[1.4em] text-[15px] font-bold">
                {devNote}
              </p>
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
        onReset={canReset ? reset : undefined}
        onChain={onChain}
      />
      </div>

      {replay ? (
        <PrizeReveal key={`replay-${replay.serial}`} owned={replay} replay onClose={() => setReplay(null)} tokenLink={linkFor(replay)} />
      ) : live ? (
        // 공개 전(pending) → 공개 후(shown)로 바뀌어도 같은 key라 카드가 그대로 유지된다
        <PrizeReveal key={`live-${live.serial}`} owned={live} onRevealed={onRevealed} onClose={() => setShown(null)} tokenLink={linkFor(live)} />
      ) : null}
    </>
  );
}
