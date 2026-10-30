import { beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeStorage } from "@/test/helpers";
import { __resetStorageCache, emptyState, loadState, sanitizeState, saveState, STORAGE_KEY, subscribeState } from "./storage";

const DNA = "0123456789012345";
const penguin = (serial: number, extra = {}) => ({ serial, dna: DNA, rarity: "rare", obtainedAt: 1, pity: false, ...extra });

beforeEach(() => __resetStorageCache());

describe("sanitizeState", () => {
  it.each([null, undefined, 42, "x", [], true])("객체가 아니면 빈 상태 (%s)", (raw) => {
    expect(sanitizeState(raw)).toEqual(emptyState());
  });

  it("잘못된 펭귄만 버리고 나머지는 살린다", () => {
    const s = sanitizeState({
      collection: [
        penguin(1),
        { serial: 2, rarity: "rare" }, // dna 없음
        penguin(3, { dna: "12" }), // 자리수 틀림
        penguin(4, { rarity: "mythic" }),
        penguin(0), // 일련번호 0
        penguin(1), // 중복
        null,
        penguin(5, { tokenId: 7 }), // tokenId 타입이 틀리면 그 필드만 버림
      ],
      pityCount: 3,
      totalPulls: 10,
      nextSerial: 6,
    });
    expect(s.collection.map((o) => o.serial)).toEqual([1, 5]);
    expect(s.collection[1]).not.toHaveProperty("tokenId");
  });

  it("공개 대기는 컬렉션에 있는 것만 남기고, 옛 저장값은 확정된 것으로 본다", () => {
    const s = sanitizeState({
      collection: [penguin(1), penguin(2)],
      pendingReveal: [{ serial: 1, pityBefore: 0, pullsBefore: 0 }, { serial: 9 }, { serial: 2, claimed: false }, { serial: 2 }],
    });
    expect(s.pendingReveal).toEqual([
      { serial: 1, pityBefore: 0, pullsBefore: 0, claimed: true },
      { serial: 2, pityBefore: 0, pullsBefore: 0, claimed: false },
    ]);
  });

  it("숫자 필드가 깨졌으면 복구하고, nextSerial은 기존 일련번호보다 커진다", () => {
    const s = sanitizeState({ collection: [penguin(7)], pityCount: -1, totalPulls: "a", nextSerial: 2 });
    expect(s).toMatchObject({ pityCount: 0, totalPulls: 1, nextSerial: 8 });
  });
});

describe("loadState / saveState", () => {
  it("깨진 JSON이면 빈 상태로 시작하고 원본은 백업 키로 옮긴다", () => {
    const { data } = installFakeStorage();
    data.set(STORAGE_KEY, "{not json");
    expect(loadState()).toEqual(emptyState());
    expect(data.get(`${STORAGE_KEY}:corrupt`)).toBe("{not json");
  });

  it("dna가 빠진 펭귄이 섞여 있어도 예외 없이 불러온다", () => {
    const { data } = installFakeStorage();
    data.set(STORAGE_KEY, JSON.stringify({ collection: [penguin(1), { serial: 2 }] }));
    expect(loadState().collection).toHaveLength(1);
  });

  it("저장이 안 되는 환경(시크릿 모드)에서는 이번 세션 메모리에 유지한다", () => {
    installFakeStorage({ throwOnWrite: true });
    const s = { ...emptyState(), totalPulls: 5 };
    saveState(s);
    expect(loadState()).toBe(s);
  });

  it("다른 탭이 저장하면 subscribe로 최신 상태를 받는다", () => {
    const { data, emitStorage } = installFakeStorage();
    const onChange = vi.fn();
    const off = subscribeState(onChange);
    data.set(STORAGE_KEY, JSON.stringify({ ...emptyState(), totalPulls: 3 }));
    emitStorage("other-key");
    expect(onChange).not.toHaveBeenCalled();
    emitStorage(STORAGE_KEY);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ totalPulls: 3 }));
    off();
    emitStorage(STORAGE_KEY);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
