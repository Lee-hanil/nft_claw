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
      <h2 id="rates-h" className="font-display text-[28px] leading-none text-cream">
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

export function PityMeter({ count, limit }: { count: number; limit: number }) {
  const left = Math.max(0, limit - count);
  const ratio = Math.min(1, count / limit);
  const hot = left <= 20;
  return (
    <section aria-labelledby="pity-h" className="bg-panel p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="pity-h" className="font-display text-[28px] leading-none text-cream">
          천장
        </h2>
        <p className="text-[16px] text-cream tabular-nums">
          {count} / {limit}
        </p>
      </div>
      <p className={`mt-3 font-display leading-none ${hot ? "text-grade-rare" : "text-marquee"} text-[34px]`}>
        {left <= 1 ? "다음 판 확정" : `${left}판 남음`}
      </p>
      <div
        className="mt-4 h-4 w-full bg-track"
        role="progressbar"
        aria-label="천장 진행도"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={count}
      >
        <div className={`h-full ${hot ? "bg-grade-rare pity-hot" : "bg-marquee"}`} style={{ width: `${ratio * 100}%`, transition: "width .4s" }} />
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-cream/80">
        {limit}판 연속으로 레어 이상이 안 나오면 {limit}번째 판은 집게가 무조건 성공하고 레어 이상이 나옵니다.
      </p>
    </section>
  );
}
