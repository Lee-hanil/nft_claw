/** 시드 고정 난수 (mulberry32). 몬테카를로 테스트가 매번 같은 결과를 내도록 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 이항 비율의 허용 오차: 기댓값 ± k·σ */
export function expectRate(hits: number, n: number, p: number, k = 5) {
  const sigma = Math.sqrt((p * (1 - p)) / n);
  const got = hits / n;
  if (Math.abs(got - p) > k * sigma) {
    throw new Error(`비율 ${got.toFixed(6)}이 기대값 ${p} ± ${(k * sigma).toFixed(6)} 밖`);
  }
}

/** node 환경용 localStorage 대역. throwOnWrite로 시크릿 모드 흉내 */
export function installFakeStorage({ throwOnWrite = false } = {}) {
  const data = new Map<string, string>();
  const events = new EventTarget();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (throwOnWrite) throw new Error("QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
  Object.assign(globalThis, {
    localStorage: storage,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
  return {
    data,
    /** 다른 탭이 저장한 것처럼 storage 이벤트를 쏜다 */
    emitStorage: (key: string | null) => events.dispatchEvent(Object.assign(new Event("storage"), { key })),
  };
}
