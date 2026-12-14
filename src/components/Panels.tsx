import { RARITY_LABEL } from "@/lib/gacha/config";
import type { Rates } from "@/lib/gacha/types";

const pct = (v: number) => {
  const n = v * 100;
  return `${n >= 10 ? n.toFixed(1).replace(/\.0$/, "") : n >= 1 ? n.toFixed(2).replace(/0$/, "").replace(/\.0$/, "") : n.toFixed(3).replace(/0+$/, "")}%`;
};

const DOT = { common: "bg-grade-common", rare: "bg-grade-rare", legendary: "bg-grade-legend" } as const;

export function RatesTable({ rates, debug }: { rates: Rates; debug: boolean }) {
  const rows = (["common", "rare", "legendary"] as const).map((k) => ({
    k,
    given: rates.rarity[k],
    perPlay: rates.rarity[k] * rates.catchRate,
  }));
  return (
    <section aria-labelledby="rates-h" className="bg-panel p-5 sm:p-6">
      <h2 id="rates-h" className="text-[20px] font-extrabold leading-tight text-cream">
        확률표{debug && <span className="text-alert"> (개발자 모드)</span>}
      </h2>
      <p className="mt-3 text-[16px] leading-relaxed text-cream">
        집게 성공 <strong className="text-marquee">{pct(rates.catchRate)}</strong>, 성공하면 아래 확률로 등급이 정해집니다.
      </p>
      <table className="rates mt-4 w-full text-[16px] text-cream">
        <thead>
          <tr>
            <th scope="col">등급</th>
            <th scope="col">성공 시</th>
            <th scope="col">한 판 기준</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k}>
              <th scope="row">
                <span className={`mr-2 inline-block h-3 w-3 align-[1px] ${DOT[r.k]}`} aria-hidden />
                {RARITY_LABEL[r.k]}
              </th>
              <td className="tabular-nums">{pct(r.given)}</td>
              <td className="tabular-nums">{pct(r.perPlay)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * 진행 바: 0%에서도 트랙이 보이게 테두리를 두르고(배경 대비 3:1 이상), 4등분 눈금과 0일 때 문구를 둔다.
 */
export function Meter({
  value,
  max,
  label,
  fillClass = "bg-marquee",
  zeroText,
}: {
  value: number;
  max: number;
  label: string;
  fillClass?: string;
  zeroText: string;
}) {
  const ratio = max ? Math.min(1, value / max) : 1;
  return (
    <div
      className="meter-track relative mt-4 h-5 w-full"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div className={`h-full ${fillClass}`} style={{ width: `${ratio * 100}%`, transition: "width .4s" }} />
      <span className="meter-ticks" aria-hidden />
      {value === 0 && (
        <span className="absolute inset-y-0 left-2.5 flex items-center text-[12px] font-bold leading-none text-cream/80" aria-hidden>
          {zeroText}
        </span>
      )}
    </div>
  );
}

/**
 * 천장. embedded면 "오늘의 플레이" 카드 안에 들어가는 한 칸(체인 모드),
 * 아니면 혼자 서는 카드(연습 모드)
 */
export function PityMeter({ count, limit, embedded = false }: { count: number; limit: number; embedded?: boolean }) {
  const left = Math.max(0, limit - count);
  const hot = left <= 20;
  const Heading = embedded ? "h3" : "h2";
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <Heading
          id="pity-h"
          className={embedded ? "text-[18px] font-extrabold leading-none text-cream" : "text-[20px] font-extrabold leading-tight text-cream"}
        >
          천장
        </Heading>
        <p className="text-[16px] text-cream tabular-nums">
          {count} / {limit}
        </p>
      </div>
      <p className={`mt-3 font-display leading-none ${hot ? "text-grade-rare" : "text-marquee"} ${embedded ? "text-[28px]" : "text-[34px]"}`}>
        {left <= 1 ? "다음 판 확정" : `${left}판 남음`}
      </p>
      <Meter
        value={count}
        max={limit}
        label="천장 진행도"
        fillClass={hot ? "bg-grade-rare pity-hot" : "bg-marquee"}
        zeroText="아직 0판"
      />
      <p className="mt-4 text-[15px] leading-relaxed text-cream/80">
        {limit}판 연속으로 레어 이상이 안 나오면 {limit}번째 판은 집게가 무조건 성공하고 레어 이상이 나옵니다.
      </p>
    </>
  );
  return embedded ? (
    <div role="group" aria-labelledby="pity-h" className="pity-embedded mt-6 border-t border-line pt-5">
      {body}
    </div>
  ) : (
    <section aria-labelledby="pity-h" className="bg-panel p-5 sm:p-6">
      {body}
    </section>
  );
}
