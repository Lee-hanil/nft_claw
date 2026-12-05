"use client";

import { useEffect, useRef } from "react";
import type { GachaError, GachaErrorCode } from "@/lib/gacha/errors";
import { serialLabel } from "./NftCard";

const REASON: Record<GachaErrorCode, string> = {
  rejected: "지갑에서 요청을 거절했습니다.",
  network: "네트워크 연결이 불안정합니다.",
  timeout: "응답이 늦어지고 있습니다. 결과는 이미 기록돼 있으니 잠시 후 다시 확인해 주세요.",
  limit: "오늘 플레이 한도를 다 썼습니다. 매일 오전 9시(한국시간)에 초기화됩니다.",
  unknown: "알 수 없는 오류가 났습니다.",
};

export type ClaimView = { status: "running" } | { status: "failed"; error: GachaError } | { status: "idle" };

interface Props {
  serial: number;
  claim: ClaimView;
  onRetry: () => void;
}

/** 출구에 떨어진 당첨 펭귄의 소유권 확정 상태. 유리창 위에 겹쳐 뜬다 */
export function ClaimStatus({ serial, claim, onRetry }: Props) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const failed = claim.status === "failed";

  // 실패하면 재시도 버튼으로 포커스 (기계가 잠겨 있어 이게 유일한 동작)
  useEffect(() => {
    if (failed) btnRef.current?.focus();
  }, [failed]);

  const title = claim.status === "running" ? "소유권 확정 중" : failed ? "확정하지 못했어요" : "확정 안 된 펭귄이 있어요";
  const body =
    claim.status === "running"
      ? `출구에 떨어진 펭귄 ${serialLabel(serial)}을 내 것으로 기록하고 있습니다.`
      : failed
        ? `${REASON[claim.error.code]} 펭귄 ${serialLabel(serial)}은 출구에 그대로 있으니 다시 시도하면 됩니다.`
        : `펭귄 ${serialLabel(serial)}의 소유권 확정이 끝나지 않았습니다.`;

  return (
    <section
      aria-labelledby="claim-h"
      role={failed ? "alert" : "status"}
      className={`w-full max-w-[440px] p-4 text-ink-dark sm:p-6 ${failed ? "bg-pink" : "bg-cream"}`}
    >
      <h2 id="claim-h" className="font-display text-[clamp(22px,4.4cqw,34px)] leading-none">
        {title}
        {claim.status === "running" && <span className="claim-dots" aria-hidden />}
      </h2>
      <p className="mt-2 text-[15px] font-bold leading-snug sm:mt-3 sm:text-[16px]">{body}</p>
      {claim.status !== "running" && (
        <button ref={btnRef} type="button" onClick={onRetry} className="arcade-btn arcade-btn-retry mt-3 sm:mt-5">
          {failed ? "다시 시도" : "확정하기"}
        </button>
      )}
    </section>
  );
}

interface NoticeProps {
  error: GachaError;
  /** timeout일 때: 결과 다시 확인 */
  onResume?: () => void;
  resuming?: boolean;
  onDismiss: () => void;
}

/**
 * 뽑기 요청이 실패했을 때.
 * timeout이면 요청은 들어갔고 결과만 늦는 것이라 "다시 뽑기"가 아니라 "결과 확인"을 권한다.
 */
export function PullErrorNotice({ error, onResume, resuming, onDismiss }: NoticeProps) {
  const waiting = error.code === "timeout" && onResume;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-cream px-5 py-4 text-ink-dark">
      <p className="min-w-0 flex-1 basis-[280px] text-[16px] font-bold leading-snug">
        {waiting
          ? "요청은 접수됐는데 결과가 늦어지고 있어요. 결과는 사라지지 않으니 잠시 후 확인해 주세요."
          : error.code === "limit"
            ? REASON.limit
            : error.code === "unknown" && error.message && error.message !== "unknown"
              ? error.message
              : `뽑기 요청이 전달되지 않았어요. ${REASON[error.code]} 판 수와 천장은 그대로이니 다시 내려 보세요.`}
      </p>
      {waiting ? (
        <button type="button" onClick={onResume} disabled={resuming} className="arcade-btn arcade-btn-retry">
          {resuming ? "확인 중…" : "결과 확인"}
        </button>
      ) : (
        <button type="button" onClick={onDismiss} className="dev-btn min-h-11">
          닫기
        </button>
      )}
    </div>
  );
}

/** 결과를 다시 받아 온 판이 실패였을 때 */
export function InfoNotice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-cream px-5 py-4 text-ink-dark">
      <p className="min-w-0 flex-1 basis-[280px] text-[16px] font-bold leading-snug">{text}</p>
      <button type="button" onClick={onDismiss} className="dev-btn min-h-11">
        닫기
      </button>
    </div>
  );
}

interface GlassNoticeProps {
  title: string;
  body: string;
  action?: { label: string; onClick?: () => void; href?: string; disabled?: boolean };
}

/** 유리창 위 안내 (지갑 연결·네트워크·하루 한도). 기계가 잠긴 이유와 풀 방법 */
export function GlassNotice({ title, body, action }: GlassNoticeProps) {
  return (
    <section aria-labelledby="glass-h" role="status" className="w-full max-w-[440px] bg-cream p-4 text-ink-dark sm:p-6">
      <h2 id="glass-h" className="font-display text-[clamp(22px,4.4cqw,34px)] leading-none">
        {title}
      </h2>
      <p className="mt-2 text-[15px] font-bold leading-snug sm:mt-3 sm:text-[16px]">{body}</p>
      {action &&
        (action.href ? (
          <a href={action.href} target="_blank" rel="noreferrer" className="arcade-btn arcade-btn-retry mt-3 sm:mt-5">
            {action.label}
          </a>
        ) : (
          <button type="button" onClick={action.onClick} disabled={action.disabled} className="arcade-btn arcade-btn-retry mt-3 sm:mt-5">
            {action.label}
          </button>
        ))}
    </section>
  );
}
