import type { GachaState } from "./types";

// v2: 인형 종류(plushId) → 펭귄 DNA 로 저장 형식 변경
const KEY = "nft-claw:v2";

export const emptyState = (): GachaState => ({ pityCount: 0, totalPulls: 0, nextSerial: 1, collection: [], pendingReveal: [] });

export function loadState(): GachaState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    return { ...emptyState(), ...(JSON.parse(raw) as Partial<GachaState>) };
  } catch {
    return emptyState();
  }
}

export function saveState(state: GachaState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장 불가 환경(시크릿 모드 등)에서는 이번 세션만 유지
  }
}
