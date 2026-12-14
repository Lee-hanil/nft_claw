"use client";

import { txUrl } from "@/lib/chain/config";
import type { PullProgress } from "@/lib/gacha/types";

/** 화면이 보여주는 한 판의 진행: 서비스 단계 + 화면이 붙이는 "공개" */
export type ProgressView = {
  stage: PullProgress["stage"] | "revealed";
  txHash?: string;
  fulfillTxHash?: string;
  /** VRF 요청 번호 (코디네이터가 준 값, 컨트랙트 PlayRequested 이벤트에 남는다) */
  requestId?: string;
  confirmations?: number;
  required?: number;
  result?: "win" | "miss";
};

/** 서비스가 알려준 단계를 지금까지의 값에 합친다 (링크는 계속 남긴다) */
export const mergeProgress = (prev: ProgressView | null, p: PullProgress): ProgressView => ({ ...prev, ...p });

const STEPS = [
  { key: "sent", label: "트랜잭션" },
  { key: "confirming", label: "블록 확인" },
  { key: "fulfilled", label: "난수 도착" },
  { key: "revealed", label: "공개" },
] as const;

const ORDER: Record<ProgressView["stage"], number> = { signing: -1, sent: 0, confirming: 1, fulfilled: 2, revealed: 3 };

function detail(step: (typeof STEPS)[number]["key"], p: ProgressView): string {
  switch (step) {
    case "sent":
      return p.stage === "signing" ? "서명 대기" : "접수";
    case "confirming":
      return p.required ? `${Math.min(p.confirmations ?? 0, p.required)}/${p.required} 블록` : "블록 대기";
    case "fulfilled":
      return "VRF 응답";
    case "revealed":
      return p.result === "miss" ? "놓쳤어요" : p.result === "win" ? "카드 공개" : "결과 확인";
  }
}

const stepState = (i: number, progress: ProgressView) => {
  const at = ORDER[progress.stage];
  // 놓친 판은 마지막 칸을 분홍으로: 전부 노랑이면 성공한 판처럼 보인다
  if (progress.stage === "revealed" && progress.result === "miss" && i === STEPS.length - 1) return "miss";
  return i < at || progress.stage === "revealed" ? "done" : i === at || (at < 0 && i === 0) ? "now" : "todo";
};

const barClass = (state: ReturnType<typeof stepState>) => (state === "miss" ? "progress-bar bg-alert" : `progress-bar progress-${state}`);

/** 조작판 가운데에 들어가는 짧은 버전 (데스크톱에서 플레이 중 기계를 보면서 단계를 볼 수 있게) */
export function PlayProgressCompact({ progress }: { progress: ProgressView }) {
  return (
    <ol className="grid w-full max-w-[360px] grid-cols-4 gap-2 text-cream" aria-hidden>
      {STEPS.map((s, i) => {
        const state = stepState(i, progress);
        return (
          <li key={s.key} className="min-w-0 text-left">
            <span className={barClass(state)} />
            {/* 빨강 바탕에서는 cream/80이어야 4.5:1을 넘는다. 흐리게 못 하니 대기 단계는 굵기로 구분한다 */}
            <span className={`mt-1.5 block truncate text-[14px] leading-tight ${state === "todo" ? "font-bold text-cream/80" : "font-extrabold"}`}>{s.label}</span>
            <span className="block truncate text-[12px] leading-snug tabular-nums text-cream/80">
              {state === "todo" ? "대기" : detail(s.key, progress)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** 트랜잭션(서명 대기 → 접수) → 블록 확인 → 난수 도착 → 공개. 기계 아래 전광판처럼 보인다 */
export function PlayProgress({ progress, explorer }: { progress: ProgressView; explorer: string | null }) {
  const at = ORDER[progress.stage];
  const current = STEPS[Math.max(0, at)];
  const playLink = progress.txHash ? txUrl(explorer, progress.txHash) : null;
  const vrfLink = progress.fulfillTxHash ? txUrl(explorer, progress.fulfillTxHash) : null;
  const done = progress.stage === "revealed";

  return (
    <section aria-labelledby="progress-h" className="bg-ink-dark px-4 py-4 text-cream sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="progress-h" className="text-[18px] font-extrabold leading-tight text-cream">
          {done ? "이번 판 기록" : "이번 판 진행"}
        </h2>
        {(playLink || vrfLink) && (
          <p className="flex gap-4 text-[14px] font-bold">
            {playLink && (
              <a href={playLink} target="_blank" rel="noreferrer" className="progress-link tap-zone">
                플레이 트랜잭션 ↗
              </a>
            )}
            {vrfLink && (
              <a href={vrfLink} target="_blank" rel="noreferrer" className="progress-link tap-zone">
                난수 트랜잭션 ↗
              </a>
            )}
          </p>
        )}
      </div>
      <ol className="mt-3 grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => {
          const state = stepState(i, progress);
          return (
            <li key={s.key} aria-current={state === "now" ? "step" : undefined} className="min-w-0">
              <span className={barClass(state)} aria-hidden />
              <span className={`mt-2 block truncate text-[15px] font-extrabold leading-tight ${state === "todo" ? "text-cream/55" : ""}`}>
                {s.label}
              </span>
              <span className={`block truncate text-[13px] leading-snug tabular-nums ${state === "todo" ? "text-cream/50" : state === "miss" ? "font-bold text-alert" : "text-cream/75"}`}>
                {state === "todo" ? "대기" : detail(s.key, progress)}
              </span>
            </li>
          );
        })}
      </ol>
      {progress.requestId && (
        <p className="mt-3 text-[13px] leading-snug text-cream/75">
          VRF 요청 번호{" "}
          <span className="font-bold tabular-nums text-cream" title={progress.requestId}>
            {progress.requestId.length > 14 ? `${progress.requestId.slice(0, 8)}…${progress.requestId.slice(-4)}` : progress.requestId}
          </span>
        </p>
      )}
      <p className="sr-only" role="status">
        {done ? "결과가 공개되었습니다" : `${current.label}: ${detail(current.key, progress)}`}
      </p>
    </section>
  );
}
