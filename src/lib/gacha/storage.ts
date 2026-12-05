import { isValidDna } from "@/lib/dna/decode";
import type { GachaState, OwnedPenguin, PendingReveal, Rarity } from "./types";

// v2: 인형 종류(plushId) → 펭귄 DNA 로 저장 형식 변경
export const STORAGE_KEY = "nft-claw:v2";
/** 읽을 수 없는 저장값은 지우지 않고 여기로 옮겨 둔다 */
const CORRUPT_KEY = `${STORAGE_KEY}:corrupt`;

export const emptyState = (): GachaState => ({ pityCount: 0, totalPulls: 0, nextSerial: 1, collection: [], pendingReveal: [] });

const RARITIES: readonly Rarity[] = ["common", "rare", "legendary"];
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function sanitizeOwned(v: unknown): OwnedPenguin | null {
  if (!isRecord(v)) return null;
  const { serial, dna, rarity, obtainedAt, pity, tokenId, txHash } = v;
  if (!isCount(serial) || serial < 1) return null;
  if (typeof dna !== "string" || !isValidDna(dna)) return null;
  if (!RARITIES.includes(rarity as Rarity)) return null;
  const owned: OwnedPenguin = {
    serial,
    dna,
    rarity: rarity as Rarity,
    obtainedAt: isCount(obtainedAt) ? obtainedAt : 0,
    pity: pity === true,
  };
  if (typeof tokenId === "string") owned.tokenId = tokenId;
  if (typeof txHash === "string") owned.txHash = txHash;
  return owned;
}

/**
 * 저장값을 검사해 올바른 GachaState로 만든다. 잘못된 펭귄·공개 대기 항목은 버리고,
 * 일련번호가 겹치지 않게 nextSerial을 맞춘다. 어떤 입력에도 예외를 던지지 않는다.
 */
export function sanitizeState(raw: unknown): GachaState {
  if (!isRecord(raw)) return emptyState();

  const seen = new Set<number>();
  const collection: OwnedPenguin[] = [];
  for (const item of Array.isArray(raw.collection) ? raw.collection : []) {
    const o = sanitizeOwned(item);
    if (o && !seen.has(o.serial)) {
      seen.add(o.serial);
      collection.push(o);
    }
  }

  const pendingSeen = new Set<number>();
  const pendingReveal: PendingReveal[] = [];
  for (const item of Array.isArray(raw.pendingReveal) ? raw.pendingReveal : []) {
    if (!isRecord(item) || !isCount(item.serial) || !seen.has(item.serial) || pendingSeen.has(item.serial)) continue;
    pendingSeen.add(item.serial);
    pendingReveal.push({
      serial: item.serial,
      pityBefore: isCount(item.pityBefore) ? item.pityBefore : 0,
      pullsBefore: isCount(item.pullsBefore) ? item.pullsBefore : 0,
      // 이 필드가 없던 이전 저장값은 당첨 즉시 확정되던 방식이었다
      claimed: item.claimed !== false,
    });
  }

  const maxSerial = collection.reduce((m, o) => Math.max(m, o.serial), 0);
  return {
    pityCount: isCount(raw.pityCount) ? raw.pityCount : 0,
    totalPulls: Math.max(isCount(raw.totalPulls) ? raw.totalPulls : 0, collection.length),
    nextSerial: Math.max(isCount(raw.nextSerial) ? raw.nextSerial : 1, maxSerial + 1),
    collection,
    pendingReveal,
  };
}

// localStorage에 쓰지 못한 상태 (시크릿 모드·용량 초과). 이 탭에서는 이 값이 진짜다
let unsaved: GachaState | null = null;

export function loadState(): GachaState {
  if (unsaved) return unsaved;
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return emptyState();
  }
  if (!raw) return emptyState();
  try {
    return sanitizeState(JSON.parse(raw));
  } catch {
    try {
      localStorage.setItem(CORRUPT_KEY, raw);
    } catch {
      // 백업도 못 하면 그냥 새로 시작
    }
    return emptyState();
  }
}

export function saveState(state: GachaState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    unsaved = null;
  } catch {
    // 저장 불가 환경에서는 이번 세션만 유지
    unsaved = state;
  }
}

/** 다른 탭이 저장하면 알려준다 */
export function subscribeState(onChange: (state: GachaState) => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) onChange(loadState());
  };
  addEventListener("storage", onStorage);
  return () => removeEventListener("storage", onStorage);
}

/** 테스트용: 모듈에 남은 미저장 상태를 비운다 */
export const __resetStorageCache = () => {
  unsaved = null;
};
