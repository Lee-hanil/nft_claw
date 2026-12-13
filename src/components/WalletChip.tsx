"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ChainStatus } from "@/lib/gacha/types";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

interface Props {
  chain: ChainStatus;
  busy: boolean;
  onConnect: () => void;
  onSwitch: () => void;
}

/**
 * 페이지 오른쪽 위 지갑 칩: 짧은 주소 · 네트워크.
 * 누르면 메뉴(주소 복사, 탐색기, 네트워크 전환, 연결 해제 방법).
 * 브라우저 지갑은 사이트가 연결을 끊을 수 없어서 "연결 해제"는 지갑에서 하는 방법을 안내한다.
 */
export function WalletChip({ chain, busy, onConnect, onSwitch }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [howTo, setHowTo] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  // 바깥을 누르거나 Esc면 닫는다
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const chip = "inline-flex min-h-11 items-center gap-2 bg-panel px-4 text-[15px] font-bold text-cream";

  if (!chain.walletAvailable) return <p className={chip}>브라우저 지갑 없음</p>;

  if (!chain.account)
    return (
      <button type="button" onClick={onConnect} disabled={busy} className={`${chip} hover:text-marquee disabled:opacity-60`}>
        지갑 연결
      </button>
    );

  const account = chain.account;
  const addressLink = chain.explorer ? `${chain.explorer}/address/${account}` : null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(account);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 클립보드 권한이 없으면 조용히 넘어간다 (주소는 탐색기 링크로도 볼 수 있다)
    }
  };
  const item = "flex min-h-11 w-full items-center px-4 text-left text-[15px] font-bold hover:bg-track";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-label={`지갑 ${short(account)}, ${chain.wrongNetwork ? "다른 네트워크" : chain.networkName}. 지갑 메뉴 열기`}
        onClick={() => {
          setOpen((v) => !v);
          setHowTo(false);
        }}
        className={`${chip} tabular-nums hover:bg-track`}
      >
        <span>{short(account)}</span>
        <span aria-hidden className="text-cream/50">
          |
        </span>
        {chain.wrongNetwork ? <span className="text-alert">다른 네트워크</span> : <span>{chain.networkName}</span>}
        <span aria-hidden className="text-[12px]">
          {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <div id={`${id}-menu`} className="absolute right-0 top-full z-[70] mt-1 w-[280px] bg-panel py-1 text-cream shadow-[0_12px_28px_rgb(0_0_0/0.5)]">
          <button type="button" className={item} onClick={copy}>
            {copied ? "복사했어요" : "주소 복사"}
          </button>
          {addressLink && (
            <a href={addressLink} target="_blank" rel="noreferrer" className={item}>
              탐색기에서 보기 ↗
            </a>
          )}
          {chain.wrongNetwork && (
            <button type="button" className={`${item} text-marquee`} onClick={onSwitch} disabled={busy}>
              {chain.networkName}로 전환
            </button>
          )}
          <button type="button" className={item} aria-expanded={howTo} onClick={() => setHowTo((v) => !v)}>
            연결 해제 방법
          </button>
          {howTo && (
            <p className="px-4 pb-3 pt-1 text-[14px] leading-relaxed text-cream">
              사이트에서는 지갑 연결을 끊을 수 없어요. 지갑 앱의 연결된 사이트 목록에서 이 사이트를 지우면 됩니다.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
