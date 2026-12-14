"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { generateDna } from "@/lib/dna/generate";
import type { PullOutcome, PullProgress, Rarity } from "@/lib/gacha/types";
import { PenguinArt } from "./PenguinArt";

/** 터치 기기(손가락이 주 입력)면 키보드 안내 대신 버튼 안내 */
const COARSE = "(pointer: coarse)";
function useCoarsePointer() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(COARSE);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(COARSE).matches,
    () => false,
  );
}

/* 좌표계: 창(window) 기준 %, x는 가운데, bottom은 아래에서부터 */
const PLUSH_W = 15; // 창 너비 대비
const PLUSH_H = 20.8; // 창 높이 대비 (창 비율 100:72)
const CLAW_H = 17;
const CLAW_REST = 3; // 집게 상단 top %
const X_MIN = 27;
const X_MAX = 91;
const CHUTE_X = 11;
const WALL_X = 23;
const SPEED = 42; // %/초

/* 3겹 더미: 가운데가 높은 산 모양 */
const SLOTS = [
  { x: 42, b: 26 }, { x: 55, b: 28 }, { x: 68, b: 28 }, { x: 81, b: 25 },
  { x: 36, b: 14 }, { x: 48, b: 15 }, { x: 60, b: 16 }, { x: 72, b: 15 }, { x: 84, b: 14 },
  { x: 31, b: 2 }, { x: 43, b: 3 }, { x: 55, b: 2 }, { x: 67, b: 3 }, { x: 79, b: 2 }, { x: 90, b: 3 },
];
/* 더미 뒤쪽에 깔린 장식용 펭귄 (집을 수 없음, 어둡게) */
const BACK_PILE = [
  { x: 48, b: 36, rot: -8 }, { x: 61, b: 39, rot: 6 }, { x: 74, b: 36, rot: -4 }, { x: 87, b: 31, rot: 9 }, { x: 35, b: 27, rot: 7 },
];

interface Plush {
  key: number;
  /** 기계 안에서는 일반 풀로 보인다. 당첨되면 뽑힌 DNA로 바뀐다 */
  dna: string;
  home: number; // 슬롯 인덱스
  x: number;
  b: number;
  rot: number;
  hidden?: boolean;
  fresh?: boolean;
}

interface Game {
  clawX: number;
  clawTop: number;
  open: number; // 0 닫힘 ~ 1 열림
  carry: number | null; // plush key
  plushes: Plush[];
  busy: boolean;
  chute: Rarity | null;
  /** 결과를 기다리는 동안 유리창 위에 계속 띄우는 안내 (지갑 승인 대기) */
  wait: string | null;
  /** 집게 옆 표시 (블록 확인 n/3) */
  tag: string | null;
}

let keySeq = 0;
const makePlush = (home: number): Plush => ({
  key: ++keySeq,
  dna: generateDna(),
  home,
  x: SLOTS[home].x,
  b: SLOTS[home].b,
  rot: Math.random() * 20 - 10,
});

const createGame = (): Game => ({
  clawX: 58,
  clawTop: CLAW_REST,
  open: 1,
  carry: null,
  plushes: SLOTS.map((_, i) => makePlush(i)),
  busy: false,
  chute: null,
  wait: null,
  tag: null,
});
const snapshot = (s: Game): Game => ({ ...s, plushes: s.plushes.map((p) => ({ ...p })) });

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const fall = (t: number) => t * t;

function tween(ms: number, fn: (t: number) => void, curve = ease) {
  return new Promise<void>((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      fn(curve(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MISS_TEXT = {
  slip: "미끄러졌다!",
  lift: "들다가 툭…",
  carry: "거의 다 왔는데!",
  error: "요청 실패",
  rejected: "취소했어요",
  timeout: "결과 대기 중",
} as const;

type Settled = { ok: true; outcome: PullOutcome } | { ok: false; code?: string };

/** 지갑 승인 안내를 띄우기 전 여유 (로컬처럼 바로 넘어가면 안 띄운다) */
const SIGN_HINT_MS = 300;

interface Props {
  locked: boolean;
  pityNext: boolean;
  /**
   * 내리기를 누른 순간 호출: 판정은 바깥(서비스)에서 한다.
   * 진행 단계를 onStage로 받아 집게를 맞춘다: 서명 대기 = 위에서 대기, 전송됨 = 내려감,
   * 블록 확인 n/3 = 한 칸씩 오므림, 결과 = 들어 올림
   */
  onGrab: (onStage: (p: PullProgress) => void) => Promise<PullOutcome>;
  /** 당첨 인형이 출구로 떨어진 뒤 호출 */
  onDelivered: () => void;
  /** 한 판의 연출이 끝났을 때 (요청 실패면 outcome 없음) */
  onFinish?: (outcome?: PullOutcome) => void;
  /** 유리창 위에 겹쳐 띄울 내용 (소유권 확정 상태 등) */
  overlay?: ReactNode;
  /** 조작판 가운데(넓은 화면)에 조작 안내 대신 보여줄 내용 (진행 단계) */
  status?: ReactNode;
  /** 내리기 버튼 자리에 대신 둘 버튼 (지갑 연결·네트워크 전환) */
  action?: ReactNode;
  /** 조작판 가운데에 늘 보이는 남은 판 수 (체인 모드) */
  counter?: ReactNode;
}

export function ClawMachine({ locked, pityNext, onGrab, onDelivered, onFinish, overlay, status, action, counter }: Props) {
  // 게임 루프는 가변 객체(g)를 직접 움직이고, 화면은 매 프레임 찍은 스냅샷(view)으로 그린다
  const [initial] = useState(createGame);
  const g = useRef<Game>(initial);
  const [view, setView] = useState<Game>(() => snapshot(initial));
  const render = useCallback(() => setView(snapshot(g.current)), []);
  const [msg, setMsg] = useState<{ id: number; text: string; tone: "miss" | "win" } | null>(null);
  const msgSeq = useRef(0);
  const say = useCallback((text: string, tone: "miss" | "win" = "miss") => setMsg({ id: ++msgSeq.current, text, tone }), []);
  const held = useRef({ left: false, right: false });
  const lockedRef = useRef(locked);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

  // 좌우 이동 루프
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const s = g.current;
      const dir = (held.current.right ? 1 : 0) - (held.current.left ? 1 : 0);
      if (dir && !s.busy && !lockedRef.current) {
        s.clawX = Math.max(X_MIN, Math.min(X_MAX, s.clawX + dir * SPEED * dt));
        render();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [render]);

  const carriedB = (s: Game) => 100 - (s.clawTop + CLAW_H - 9) - PLUSH_H;

  const drop = useCallback(async () => {
    const s = g.current;
    if (s.busy || lockedRef.current) return;
    s.busy = true;
    held.current = { left: false, right: false };
    setMsg(null);
    // 진행 단계와 결과를 받아 두고, 바뀔 때마다 기다리던 쪽을 깨운다
    let latest = { stage: "signing" } as PullProgress;
    // 콜백에서 바뀌는 값이라 TS가 좁히지 않도록 함수로 읽는다
    const cur = () => latest;
    let done: Settled | null = null;
    let wake: (() => void) | null = null;
    const poke = () => {
      const w = wake;
      wake = null;
      w?.();
    };
    const changed = () => new Promise<void>((r) => (wake = r));
    onGrab((p) => {
      latest = p;
      poke();
    }).then(
      (outcome) => ((done = { ok: true, outcome }), poke()),
      (e: { code?: string }) => ((done = { ok: false, code: e?.code }), poke()),
    );
    const failText = (r: { code?: string }) => (r.code === "timeout" ? MISS_TEXT.timeout : r.code === "rejected" ? MISS_TEXT.rejected : MISS_TEXT.error);

    // 1) 서명 대기: 집게는 위에서 기다린다 (거절하면 아무 일도 없던 것처럼 끝)
    const hint = setTimeout(() => {
      if (!done && cur().stage === "signing") {
        s.wait = "지갑에서 승인해 주세요";
        render();
      }
    }, SIGN_HINT_MS);
    while (!done && cur().stage === "signing") await changed();
    clearTimeout(hint);
    s.wait = null;
    const early = done as Settled | null;
    if (early && !early.ok) {
      say(failText(early));
      s.busy = false;
      render();
      onFinish?.();
      return;
    }

    // 집게 바로 아래 펭귄 중 가장 위에 쌓인 것, 없으면 가장 가까운 것
    const visible = s.plushes.filter((p) => !p.hidden);
    const under = visible.filter((p) => Math.abs(p.x - s.clawX) < PLUSH_W / 2);
    const target = under.length
      ? under.reduce((best, p) => (p.b > best.b ? p : best))
      : visible.reduce((best, p) => (Math.abs(p.x - s.clawX) < Math.abs(best.x - s.clawX) ? p : best));
    const targetTop = 100 - (target.b + PLUSH_H);
    const depth = targetTop - CLAW_H + 6;

    await tween(1100, (t) => {
      s.clawTop = CLAW_REST + (depth - CLAW_REST) * t;
      render();
    });
    // 2) 블록 확인마다 한 칸씩 오므린다 (오므릴수록 인형을 집게 쪽으로 끌어당김). 다 오므리는 건 결과가 왔을 때
    const fromX = target.x;
    const gripTo = (to: number) => {
      const from = s.open;
      return tween(320, (t) => {
        s.open = from + (to - from) * t;
        target.x = fromX + (s.clawX - fromX) * (1 - s.open) * 0.7;
        render();
      });
    };
    const gripFor = (p: PullProgress) =>
      p.stage === "confirming" && p.required ? 1 - 0.8 * (Math.min(p.confirmations, p.required) / p.required) : p.stage === "fulfilled" ? 0.2 : 1;
    for (;;) {
      const now = done as Settled | null;
      if (now) break;
      const p = cur();
      s.tag = p.stage === "confirming" ? `${Math.min(p.confirmations, p.required)}/${p.required}` : null;
      const want = gripFor(p);
      if (want < s.open - 0.01) await gripTo(want);
      else {
        render();
        await changed();
      }
    }
    s.tag = null;
    const res = done as unknown as Settled;
    if (res.ok) await gripTo(0);
    else {
      // 판정이 안 됐으니 아무 일도 없던 것처럼 집게를 연다 (판 수·천장 그대로)
      s.open = 0.6;
      render();
      say(failText(res));
      const pulledX = target.x;
      await Promise.all([
        tween(500, (t) => {
          target.x = pulledX + (fromX - pulledX) * t;
          render();
        }),
        tween(900, (t) => {
          s.clawTop = depth + (CLAW_REST - depth) * t;
          render();
        }),
      ]);
      s.open = 1;
      s.busy = false;
      render();
      onFinish?.();
      return;
    }
    const { outcome } = res;
    // 당첨이면 집힌 펭귄이 뽑힌 DNA의 모습이 된다 (등급 변신은 카드에서 공개)
    if (outcome.kind === "win") target.dna = outcome.dna;
    const restore = async (p: Plush, landX: number) => {
      const fromB = p.b;
      const landB = 10 + Math.random() * 6;
      p.x = landX;
      await tween(420, (t) => {
        p.b = fromB + (landB - fromB) * t;
        p.rot += 2;
        render();
      }, fall);
      const sx = p.x;
      const sb = p.b;
      const home = SLOTS[p.home];
      await tween(500, (t) => {
        p.x = sx + (home.x - sx) * t;
        p.b = sb + (home.b - sb) * t;
        render();
      });
    };
    const liftTo = (toTop: number, ms: number) => {
      const from = s.clawTop;
      return tween(ms, (t) => {
        s.clawTop = from + (toTop - from) * t;
        if (s.carry === target.key) {
          target.x = s.clawX;
          target.b = carriedB(s);
        }
        render();
      });
    };

    if (outcome.kind === "miss" && outcome.stage === "slip") {
      s.open = 0.35;
      render();
      await liftTo(CLAW_REST, 900);
      await restore(target, target.x);
      say(MISS_TEXT.slip);
    } else {
      s.carry = target.key;
      target.rot = 0;
      if (outcome.kind === "miss" && outcome.stage === "lift") {
        const at = depth - (depth - CLAW_REST) * outcome.dropAt;
        await liftTo(at, 900 * outcome.dropAt);
        s.carry = null;
        s.open = 0.45;
        say(MISS_TEXT.lift);
        await Promise.all([restore(target, target.x), liftTo(CLAW_REST, 700)]);
      } else {
        await liftTo(CLAW_REST, 900);
        await wait(150);
        const startX = s.clawX;
        const endX = outcome.kind === "miss" ? startX + (WALL_X + 2 - startX) * outcome.dropAt : CHUTE_X;
        await tween(Math.max(250, (startX - endX) * 22), (t) => {
          s.clawX = startX + (endX - startX) * t;
          target.x = s.clawX;
          render();
        });
        s.carry = null;
        s.open = 1;
        if (outcome.kind === "miss") {
          say(MISS_TEXT.carry);
          await restore(target, Math.max(target.x, X_MIN));
        } else {
          s.chute = outcome.rarity;
          const fromB = target.b;
          await tween(520, (t) => {
            target.b = fromB + (-30 - fromB) * t;
            render();
          }, fall);
          target.hidden = true;
          say(outcome.pityTriggered ? "천장 도달! 획득!" : "획득!", "win");
          await wait(outcome.rarity === "common" ? 250 : 900);
          onDelivered();
          // 빈 자리 채우기
          s.plushes = s.plushes.map((p) => (p.key === target.key ? { ...makePlush(p.home), fresh: true } : p));
          s.chute = null;
        }
        // 집게 원위치
        const back = s.clawX;
        await tween(700, (t) => {
          s.clawX = back + (58 - back) * t;
          render();
        });
      }
    }

    s.open = 1;
    s.busy = false;
    render();
    onFinish?.(outcome);
  }, [onGrab, onDelivered, onFinish, render, say]);

  // 방향 버튼에 포커스가 있을 때 Enter로 한 칸씩
  const nudge = useCallback(
    (dx: number) => {
      const live = g.current;
      if (live.busy || lockedRef.current) return;
      live.clawX = Math.max(X_MIN, Math.min(X_MAX, live.clawX + dx));
      render();
    },
    [render],
  );

  // 키보드
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowLeft") held.current.left = true;
      else if (e.key === "ArrowRight") held.current.right = true;
      else if (e.code === "Space") {
        // 기계 밖 버튼·링크(초기화, Etherscan 등)에 포커스가 있으면 그쪽 기본 동작을 따른다
        const t = e.target as HTMLElement;
        if (t?.closest?.("button, a[href], select, summary") && !t.closest("[data-claw-controls]")) return;
        e.preventDefault();
        if (!e.repeat) drop();
      } else return;
      if (e.key.startsWith("Arrow")) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") held.current.left = false;
      if (e.key === "ArrowRight") held.current.right = false;
    };
    const blur = () => (held.current = { left: false, right: false });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [drop]);

  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 1600);
    return () => clearTimeout(id);
  }, [msg]);

  const s = view;
  const [backPile] = useState(() => BACK_PILE.map((b) => ({ ...b, dna: generateDna() })));
  const busy = s.busy || locked;
  const coarse = useCoarsePointer();
  const prong = 8 + s.open * 26;
  const sorted = [...s.plushes].sort((a, b) => b.b - a.b);

  const hold = useCallback((dir: "left" | "right", on: boolean) => {
    held.current[dir] = on;
  }, []);

  return (
    <div className="@container flex flex-col">
      <div className="relative">
      {/* 유리창 */}
      <div className="relative aspect-[100/72] w-full overflow-hidden bg-glass" aria-label="집게 기계 내부" role="img">
        <div className="absolute inset-x-0 top-0 h-[7%] bg-glass-deep" />
        {/* 상단 조명: 등 + 빛 원뿔 (당첨 시 등급 색으로 깜빡) */}
        <div className="light-cone pointer-events-none absolute inset-x-[6%] top-[7%] bottom-0" aria-hidden />
        <div className={`top-light absolute left-[6%] right-[6%] top-[5.6%] h-[1.6%] ${s.chute ? `top-light-${s.chute}` : ""}`} aria-hidden />
        {/* 레일 */}
        <div className="absolute left-[4%] right-[4%] top-[3.2%] h-[1.4%] bg-rail" />
        {/* 바닥 */}
        <div className="absolute inset-x-0 bottom-0 h-[16%] bg-glass-floor" />
        {/* 출구 칸 */}
        <div className="absolute bottom-0 left-0 h-[38%] w-[23%] bg-glass-deep" />
        <div className="absolute bottom-0 h-[38%] w-[2%] bg-cabinet" style={{ left: `${WALL_X - 2}%` }} />
        <div
          className={`chute-light absolute bottom-0 left-[1.5%] h-[5%] w-[18%] ${s.chute ? `chute-${s.chute}` : ""}`}
          aria-hidden
        />
        <p className="absolute bottom-[42%] left-0 w-[23%] text-center font-display text-[clamp(14px,1.8vw,22px)] leading-none text-marquee">
          출구
        </p>

        {/* 더미 뒤쪽 */}
        {backPile.map((p) => (
          <div
            key={`${p.x}-${p.b}`}
            className="absolute brightness-[0.55]"
            style={{ left: `${p.x - PLUSH_W / 2}%`, bottom: `${p.b}%`, width: `${PLUSH_W}%`, height: `${PLUSH_H}%`, transform: `rotate(${p.rot}deg)`, zIndex: 1 }}
            aria-hidden
          >
            <PenguinArt dna={p.dna} grade="common" className="h-full w-full" />
          </div>
        ))}

        {/* 인형 더미 */}
        {sorted.map((p) =>
          p.hidden ? null : (
            <div
              key={p.key}
              className={`absolute ${p.fresh ? "plush-fresh" : ""}`}
              style={{
                left: `${p.x - PLUSH_W / 2}%`,
                bottom: `${p.b}%`,
                width: `${PLUSH_W}%`,
                height: `${PLUSH_H}%`,
                transform: `rotate(${p.rot}deg)`,
                zIndex: s.carry === p.key ? 39 : Math.round(40 - p.b),
              }}
            >
              <PenguinArt dna={p.dna} grade="common" className="h-full w-full" />
            </div>
          ),
        )}

        {/* 집게 */}
        <div className="absolute top-0 z-40 w-[14%] -translate-x-1/2" style={{ left: `${s.clawX}%`, height: `${s.clawTop + CLAW_H}%` }}>
          <div className="absolute left-1/2 top-0 w-[4px] -translate-x-1/2 bg-cable" style={{ height: `${(s.clawTop / (s.clawTop + CLAW_H)) * 100 + 4}%` }} />
          <svg viewBox="0 0 100 100" className="absolute bottom-0 left-0 w-full" style={{ height: `${(CLAW_H / (s.clawTop + CLAW_H)) * 100}%` }} aria-hidden>
            <rect x="30" y="0" width="40" height="26" fill="#E3E8EA" stroke="#2A3236" strokeWidth="3" />
            <rect x="30" y="18" width="40" height="8" fill="#FFCC1F" />
            <g transform={`rotate(${prong} 38 26)`}>
              <path d="M38 26 L22 62 L34 92 L40 88 L32 62 L44 30 Z" fill="#C9D2D6" stroke="#2A3236" strokeWidth="3" strokeLinejoin="round" />
            </g>
            <g transform={`rotate(${-prong} 62 26)`}>
              <path d="M62 26 L78 62 L66 92 L60 88 L68 62 L56 30 Z" fill="#C9D2D6" stroke="#2A3236" strokeWidth="3" strokeLinejoin="round" />
            </g>
          </svg>
          {/* 블록 확인 n/3: 집게 머리 옆 (오른쪽 벽 가까이면 왼쪽에) */}
          {s.tag && (
            <span
              className={`absolute whitespace-nowrap bg-marquee px-2 py-1 font-display text-[clamp(12px,1.8vw,20px)] leading-none tabular-nums text-ink-dark ${s.clawX > 76 ? "right-[78%]" : "left-[78%]"}`}
              style={{ bottom: `${(CLAW_H * 0.72 / (s.clawTop + CLAW_H)) * 100}%` }}
              aria-hidden
            >
              {s.tag}
            </span>
          )}
        </div>

        {/* 유리 반사광 (펭귄·집게 위에 겹침) */}
        <div className="glass-glare pointer-events-none absolute inset-0 z-[45]" aria-hidden>
          <span className="left-[56%] w-[9%] opacity-[0.07]" />
          <span className="left-[68%] w-[2.6%] opacity-[0.1]" />
          <span className="left-[8%] w-[4%] opacity-[0.05]" />
        </div>

        {s.wait && !msg && (
          <p className="absolute left-1/2 top-[22%] z-50 -translate-x-1/2 whitespace-nowrap bg-cream px-4 py-2 font-display text-[clamp(18px,3vw,32px)] leading-none text-ink-dark" role="status">
            {s.wait}
          </p>
        )}
        {msg && (
          <p
            key={msg.id}
            className={`msg-pop absolute left-1/2 top-[22%] z-50 -translate-x-1/2 whitespace-nowrap px-4 py-2 font-display text-[clamp(22px,4.2vw,44px)] leading-none ${
              msg.tone === "win" ? "bg-marquee text-ink-dark" : "bg-cream text-cabinet"
            }`}
            role="status"
          >
            {msg.text}
          </p>
        )}
        {pityNext && !s.busy && (
          <p className="absolute right-[3%] top-[10%] z-50 bg-grade-rare px-3 py-1.5 font-display text-[clamp(13px,1.6vw,18px)] text-ink-dark">
            다음 판 레어 확정
          </p>
        )}
      </div>
      {/* role="img" 안에 두면 버튼이 접근성 트리에서 사라지므로 유리창 바깥 형제로 겹친다 */}
      {overlay && <div className="absolute inset-0 z-50 flex items-center justify-center overflow-y-auto bg-glass-deep/85 p-[4%]">{overlay}</div>}
      </div>

      {/* 조작판 */}
      <div data-claw-controls className="flex items-center justify-between gap-3 bg-cabinet-deep px-[5%] py-4 @[560px]:py-5">
        <div className="flex gap-3">
          <DirButton dir="left" disabled={busy} onHold={hold} onNudge={nudge} coarse={coarse} />
          <DirButton dir="right" disabled={busy} onHold={hold} onNudge={nudge} coarse={coarse} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
          {counter}
          {status ? (
            <div className="hidden min-w-0 justify-center @[600px]:flex">{status}</div>
          ) : coarse ? (
            // 터치 기기: 키보드가 없으니 버튼 안내. 좁은 조작판에서도 보이게 작은 글자로
            <p className={`whitespace-nowrap text-center text-[13px] leading-snug text-cream @[600px]:text-[15px] ${busy ? "invisible" : ""}`}>
              화살표로 맞추고
              <br />
              내리기를 눌러요
            </p>
          ) : (
            // 잠겨 있으면(유리창 안내가 떠 있을 때 등) 조작 안내는 감춘다. 자리는 그대로 둬서 버튼이 움직이지 않게
            <p className={`hidden text-center text-[15px] leading-snug text-cream @[600px]:block ${busy ? "invisible" : ""}`}>
              ← → 로 위치를 맞추고
              <br />
              스페이스로 내리세요
            </p>
          )}
        </div>
        {action ?? (
          <button type="button" onClick={drop} disabled={busy} className="arcade-btn arcade-btn-drop" aria-keyshortcuts={coarse ? undefined : "Space"}>
            <span className="font-display text-[22px] leading-none sm:text-[26px]">내리기</span>
            {!coarse && <span className="hidden text-[12px] font-bold leading-none opacity-80 @[480px]:block" aria-hidden>SPACE</span>}
          </button>
        )}
      </div>
    </div>
  );
}

interface DirProps {
  dir: "left" | "right";
  disabled: boolean;
  onHold: (dir: "left" | "right", on: boolean) => void;
  onNudge: (dx: number) => void;
  coarse: boolean;
}

/** 누르고 있는 동안 계속 이동, 키보드 포커스 상태에선 Enter로 한 칸 */
function DirButton({ dir, disabled, onHold, onNudge, coarse }: DirProps) {
  const left = dir === "left";
  const release = () => onHold(dir, false);
  return (
    <button
      type="button"
      aria-label={`집게 ${left ? "왼쪽" : "오른쪽"}으로${coarse ? "" : left ? " (← 키)" : " (→ 키)"}`}
      disabled={disabled}
      className="arcade-btn arcade-btn-dir"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onHold(dir, true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={(e) => {
        // Space는 전역 "내리기", Enter는 한 칸 이동
        if (e.key === "Enter") {
          e.preventDefault();
          onNudge(left ? -6 : 6);
        }
      }}
    >
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <path d={left ? "M15 4 L7 12 L15 20" : "M9 4 L17 12 L9 20"} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="square" />
      </svg>
    </button>
  );
}
