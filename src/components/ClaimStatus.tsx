"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { GachaError, GachaErrorCode } from "@/lib/gacha/errors";
import { serialLabel } from "./NftCard";

const REASON: Record<GachaErrorCode, string> = {
  rejected: "지갑에서 요청을 거절했습니다.",
  network: "네트워크 연결이 불안정합니다.",
  timeout: "응답이 늦어지고 있습니다. 결과는 이미 기록돼 있으니 잠시 후 다시 확인해 주세요.",
  limit: "오늘 플레이 한도를 다 썼습니다. 매일 오전 9시(한국시간)에 초기화됩니다.",
  funds: "가스비로 쓸 테스트 ETH가 부족합니다.",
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
      className={`m-auto w-full max-w-[440px] p-4 text-ink-dark sm:p-6 ${failed ? "bg-alert" : "bg-cream"}`}
    >
      <h2 id="claim-h" className="text-[clamp(20px,4cqw,26px)] font-extrabold leading-tight">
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

/** 테스트 ETH를 받는 곳 (Google Cloud Web3 Sepolia Faucet) */
export const SEPOLIA_FAUCET = "https://cloud.google.com/application/web3/faucet/ethereum/sepolia";

/** 서비스가 직접 쓴 안내(한국어)인지, 지갑·라이브러리 원문(영어)인지 */
const ownText = (m?: string) => !!m && /[가-힣]/.test(m);

interface NoticeProps {
  error: GachaError;
  /** timeout일 때: 결과 다시 확인 */
  onResume?: () => void;
  resuming?: boolean;
  onDismiss: () => void;
}

/**
 * 뽑기 요청이 실패했을 때. 유리창 위에 뜬다 (기계를 보고 있는 자리라 어느 화면 폭에서도 보인다).
 * timeout이면 요청은 들어갔고 결과만 늦는 것이라 "다시 뽑기"가 아니라 "결과 확인"을 권한다.
 */
export function PullErrorNotice({ error, onResume, resuming, onDismiss }: NoticeProps) {
  if (error.code === "timeout" && onResume) {
    return (
      <GlassNotice
        title="결과가 늦어지고 있어요"
        body="요청은 접수됐어요. 결과는 사라지지 않으니 잠시 후 확인해 주세요."
        action={{ label: resuming ? "확인 중…" : "결과 확인", onClick: onResume, disabled: resuming }}
        autoFocus
      />
    );
  }
  const dismiss = { label: "닫기", onClick: onDismiss };
  const own = ownText(error.message);
  if (error.code === "funds") {
    // 휴대폰 유리창 높이에 맞게 본문은 두 줄 안쪽으로
    return (
      <GlassNotice
        title="가스비가 부족해요"
        body="가스비로 쓸 테스트 ETH가 필요해요. 받은 뒤 다시 내려 보세요."
        action={dismiss}
        link={{ label: "Sepolia ETH 받기", href: SEPOLIA_FAUCET, external: true }}
        alert
        autoFocus
      />
    );
  }
  if (error.code === "limit") {
    // 서비스가 붙인 한국어 메시지면 내 한도·전체 한도가 구분된다 (컨트랙트 revert 원문은 영어)
    return (
      <GlassNotice
        title={own ? error.message : "오늘 한도를 다 썼어요"}
        body="매일 오전 9시(한국시간)에 초기화됩니다."
        action={dismiss}
        alert
        autoFocus
      />
    );
  }
  if (error.code === "unknown" && error.message && error.message !== "unknown") {
    return own ? (
      <GlassNotice title="뽑기 요청이 실패했어요" body={error.message} action={dismiss} alert autoFocus />
    ) : (
      // 지갑·RPC 원문(영어)은 화면에 바로 띄우지 않고 "자세히"에 둔다
      <GlassNotice
        title="뽑기 요청이 실패했어요"
        body="지갑이나 체인에서 요청을 처리하지 못했어요. 판 수와 천장은 그대로예요."
        action={dismiss}
        detail={error.message}
        alert
        autoFocus
      />
    );
  }
  return (
    <GlassNotice
      title="뽑기 요청이 전달되지 않았어요"
      body={`${REASON[error.code]} 판 수와 천장은 그대로이니 다시 내려 보세요.`}
      action={dismiss}
      // 지갑에서 직접 취소한 건 오류가 아니므로 경고색을 쓰지 않는다
      alert={error.code !== "rejected"}
      autoFocus
    />
  );
}

/** 결과를 다시 받아 온 판이 실패였을 때 */
export function InfoNotice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return <GlassNotice title="결과가 도착했어요" body={text} action={{ label: "닫기", onClick: onDismiss }} autoFocus />;
}

interface NoticeLink {
  label: string;
  href: string;
  /** 다른 사이트: 새 탭으로 */
  external?: boolean;
}

interface GlassNoticeProps {
  title: string;
  body: string;
  action?: { label: string; onClick?: () => void; disabled?: boolean } | NoticeLink;
  /** 버튼 아래 작은 텍스트 링크 (다른 길) */
  link?: NoticeLink;
  /** 실패 안내: 분홍 바탕 + 스크린리더에 바로 알림 */
  alert?: boolean;
  /** 뜨자마자 버튼으로 포커스 (사용자가 방금 한 동작의 결과일 때) */
  autoFocus?: boolean;
  /** 접어 두는 원문 (오류 메시지 등). 버튼 옆 "자세히"로 펼친다 */
  detail?: string;
}

const linkProps = (l: NoticeLink) => (l.external ? { href: l.href, target: "_blank", rel: "noreferrer" } : { href: l.href });

/** 유리창 위 안내 (지갑 연결·네트워크·하루 한도·요청 실패). 기계가 잠긴 이유와 풀 방법 */
export function GlassNotice({ title, body, action, link, alert, autoFocus, detail }: GlassNoticeProps) {
  const id = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const [showDetail, setShowDetail] = useState(false);
  useEffect(() => {
    if (autoFocus) btnRef.current?.focus();
  }, [autoFocus]);

  return (
    <section
      aria-labelledby={id}
      role={alert ? "alert" : "status"}
      // m-auto: 유리창보다 길어지면(휴대폰에서 자세히를 펼칠 때 등) 위가 잘리지 않고 스크롤된다
      className={`m-auto w-full max-w-[440px] p-4 text-ink-dark sm:p-6 ${alert ? "bg-alert" : "bg-cream"}`}
    >
      <h2 id={id} className="text-[clamp(20px,4cqw,26px)] font-extrabold leading-tight">
        {title}
      </h2>
      <p className="mt-2 text-[15px] font-bold leading-snug sm:mt-3 sm:text-[16px]">{body}</p>
      {(action || detail) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-5">
          {action &&
            ("href" in action ? (
              <a {...linkProps(action)} className="arcade-btn arcade-btn-retry">
                {action.label}
              </a>
            ) : (
              <button ref={btnRef} type="button" onClick={action.onClick} disabled={action.disabled} className="arcade-btn arcade-btn-retry">
                {action.label}
              </button>
            ))}
          {detail && (
            <button
              type="button"
              aria-expanded={showDetail}
              aria-controls={`${id}-detail`}
              onClick={() => setShowDetail((v) => !v)}
              className="min-h-11 text-[15px] font-bold underline decoration-2 underline-offset-4 hover:decoration-4"
            >
              {showDetail ? "접기" : "자세히"}
            </button>
          )}
        </div>
      )}
      {detail && showDetail && (
        <p id={`${id}-detail`} className="mt-3 max-h-28 overflow-y-auto [overflow-wrap:anywhere] bg-[rgb(0_0_0/0.08)] p-2.5 text-[13px] leading-snug">
          {detail}
        </p>
      )}
      {link && (
        <p className="mt-2">
          <a {...linkProps(link)} className="inline-flex min-h-11 items-center text-[15px] font-bold underline decoration-2 underline-offset-4 hover:decoration-4">
            {link.label}
            {link.external && " ↗"}
          </a>
        </p>
      )}
    </section>
  );
}
