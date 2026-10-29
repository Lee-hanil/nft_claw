"use client";

import { useEffect, useRef } from "react";

interface Props {
  colors: readonly string[];
  count: number;
  /** 전설: 몇 초 동안 계속 쏟아짐 */
  stream?: number;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  w: number;
  h: number;
  c: string;
}

export function Confetti({ colors, count, stream = 0 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const resize = () => {
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
    };
    resize();
    addEventListener("resize", resize);

    const bits: Bit[] = [];
    const burst = (n: number, fromTop = false) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 6 + Math.random() * 12;
        bits.push({
          x: fromTop ? Math.random() * innerWidth : innerWidth / 2,
          y: fromTop ? -20 : innerHeight * 0.45,
          vx: fromTop ? Math.random() * 2 - 1 : Math.cos(a) * sp,
          vy: fromTop ? 2 + Math.random() * 3 : Math.sin(a) * sp - 6,
          r: Math.random() * 6,
          vr: Math.random() * 0.3 - 0.15,
          w: 6 + Math.random() * 8,
          h: 4 + Math.random() * 6,
          c: colors[Math.floor(Math.random() * colors.length)],
        });
      }
    };
    burst(reduce ? Math.round(count / 4) : count);

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (!reduce && stream && now - start < stream * 1000) burst(6, true);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.vy += 0.32;
        b.vx *= 0.985;
        b.x += b.vx;
        b.y += b.vy;
        b.r += b.vr;
        if (b.y > innerHeight + 40) {
          bits.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.r);
        ctx.scale(1, Math.cos(b.r * 3));
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      if (bits.length || now - start < stream * 1000) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
    };
  }, [colors, count, stream]);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[70] h-full w-full" aria-hidden />;
}
