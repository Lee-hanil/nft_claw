// SPDX-License-Identifier: MIT
// 자동 생성 파일. 원본: src/lib/dna/traits.ts → npm run gen:contracts. 직접 고치지 말 것.
pragma solidity ^0.8.24;

/// @notice 펭귄 특성 표 (부위 8개, 특성 75종)
library PenguinTraits {
    error UnknownTrait(uint256 part, uint256 idx);

    uint256 internal constant PARTS = 8;
    /// 부위별 특성 수
    bytes internal constant COUNTS = hex"0a090a080a090a09";
    /// 부위 순서대로, 부위마다 [일반 풀 가중치들][레어 풀][전설 풀]. 풀마다 합 100
    bytes internal constant WEIGHTS = hex"1e190f0a0a05040100000a0a0a0c0c0f0d0a0800000000000005050f0f3c230f0f0f0a080200000f0a0c0c0f0e0c0a000505050505050a0f2d1e140f0a0a08050200000a0a0a0c0c0c0e0a0a000505050505050a0a0f2328190f0a070300000f0f0f0f0f0f0a000505050a0a0a0f2823140f0a080504020100050a0a0a0c0d0f0d0c000000000000000000006423140f0c0805030200050c0c0c0c0c0f14000000050505050a0f371e140f0a0a0704020200050a0a0a0a0c0d0f0f0000000505050505050f371e14140f0805020000050a0a0a0f0f0f14000000000005050a143c";

    function partKey(uint256 part) internal pure returns (string memory) {
        if (part == 0) return "body";
        if (part == 1) return "belly";
        if (part == 2) return "eyes";
        if (part == 3) return "beak";
        if (part == 4) return "hat";
        if (part == 5) return "neck";
        if (part == 6) return "hand";
        if (part == 7) return "background";
        revert UnknownTrait(part, 0);
    }

    function partLabel(uint256 part) internal pure returns (string memory) {
        if (part == 0) return unicode"몸 색";
        if (part == 1) return unicode"배 무늬";
        if (part == 2) return unicode"눈";
        if (part == 3) return unicode"부리";
        if (part == 4) return unicode"모자";
        if (part == 5) return unicode"목 장식";
        if (part == 6) return unicode"손 소품";
        if (part == 7) return unicode"배경";
        revert UnknownTrait(part, 0);
    }

    function variantName(uint256 part, uint256 idx) internal pure returns (string memory) {
        if (part == 0) {
            if (idx == 0) return unicode"남색";
            if (idx == 1) return unicode"먹색";
            if (idx == 2) return unicode"하늘색";
            if (idx == 3) return unicode"민트";
            if (idx == 4) return unicode"복숭아";
            if (idx == 5) return unicode"베리";
            if (idx == 6) return unicode"말차";
            if (idx == 7) return unicode"밤하늘";
            if (idx == 8) return unicode"얼음";
            if (idx == 9) return unicode"황금 몸";
        }
        if (part == 1) {
            if (idx == 0) return unicode"흰 배";
            if (idx == 1) return unicode"하트";
            if (idx == 2) return unicode"줄무늬";
            if (idx == 3) return unicode"물방울";
            if (idx == 4) return unicode"별";
            if (idx == 5) return unicode"단추";
            if (idx == 6) return unicode"초승달";
            if (idx == 7) return unicode"번개";
            if (idx == 8) return unicode"태양 문장";
        }
        if (part == 2) {
            if (idx == 0) return unicode"동글 눈";
            if (idx == 1) return unicode"웃는 눈";
            if (idx == 2) return unicode"졸린 눈";
            if (idx == 3) return unicode"윙크";
            if (idx == 4) return unicode"반짝 눈";
            if (idx == 5) return unicode"왕눈";
            if (idx == 6) return unicode"동그란 안경";
            if (idx == 7) return unicode"선글라스";
            if (idx == 8) return unicode"하트 눈";
            if (idx == 9) return unicode"별빛 눈";
        }
        if (part == 3) {
            if (idx == 0) return unicode"주황 부리";
            if (idx == 1) return unicode"노랑 부리";
            if (idx == 2) return unicode"분홍 부리";
            if (idx == 3) return unicode"활짝 웃음";
            if (idx == 4) return unicode"메롱";
            if (idx == 5) return unicode"휘파람";
            if (idx == 6) return unicode"콧수염";
            if (idx == 7) return unicode"황금 부리";
        }
        if (part == 4) {
            if (idx == 0) return unicode"없음";
            if (idx == 1) return unicode"털모자";
            if (idx == 2) return unicode"야구모자";
            if (idx == 3) return unicode"리본";
            if (idx == 4) return unicode"새싹";
            if (idx == 5) return unicode"헤드폰";
            if (idx == 6) return unicode"고깔모자";
            if (idx == 7) return unicode"해적모자";
            if (idx == 8) return unicode"천사 링";
            if (idx == 9) return unicode"왕관";
        }
        if (part == 5) {
            if (idx == 0) return unicode"없음";
            if (idx == 1) return unicode"목도리";
            if (idx == 2) return unicode"나비넥타이";
            if (idx == 3) return unicode"방울";
            if (idx == 4) return unicode"반다나";
            if (idx == 5) return unicode"넥타이";
            if (idx == 6) return unicode"진주 목걸이";
            if (idx == 7) return unicode"메달";
            if (idx == 8) return unicode"왕실 망토";
        }
        if (part == 6) {
            if (idx == 0) return unicode"없음";
            if (idx == 1) return unicode"생선";
            if (idx == 2) return unicode"아이스크림";
            if (idx == 3) return unicode"풍선";
            if (idx == 4) return unicode"막대사탕";
            if (idx == 5) return unicode"꽃";
            if (idx == 6) return unicode"코코아";
            if (idx == 7) return unicode"게임패드";
            if (idx == 8) return unicode"별 지팡이";
            if (idx == 9) return unicode"황금 홀";
        }
        if (part == 7) {
            if (idx == 0) return unicode"크림";
            if (idx == 1) return unicode"민트";
            if (idx == 2) return unicode"하늘";
            if (idx == 3) return unicode"복숭아";
            if (idx == 4) return unicode"눈 오는 날";
            if (idx == 5) return unicode"빙산";
            if (idx == 6) return unicode"별밤";
            if (idx == 7) return unicode"오로라";
            if (idx == 8) return unicode"황금 오라";
        }
        revert UnknownTrait(part, idx);
    }

    function variantRarity(uint256 part, uint256 idx) internal pure returns (string memory) {
        if (part == 0) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"흔함";
            if (idx == 3) return unicode"보통";
            if (idx == 4) return unicode"보통";
            if (idx == 5) return unicode"희귀";
            if (idx == 6) return unicode"희귀";
            if (idx == 7) return unicode"영웅";
            if (idx == 8) return unicode"영웅";
            if (idx == 9) return unicode"전설";
        }
        if (part == 1) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"흔함";
            if (idx == 3) return unicode"흔함";
            if (idx == 4) return unicode"보통";
            if (idx == 5) return unicode"보통";
            if (idx == 6) return unicode"희귀";
            if (idx == 7) return unicode"영웅";
            if (idx == 8) return unicode"전설";
        }
        if (part == 2) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"흔함";
            if (idx == 3) return unicode"보통";
            if (idx == 4) return unicode"보통";
            if (idx == 5) return unicode"보통";
            if (idx == 6) return unicode"희귀";
            if (idx == 7) return unicode"희귀";
            if (idx == 8) return unicode"영웅";
            if (idx == 9) return unicode"전설";
        }
        if (part == 3) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"보통";
            if (idx == 3) return unicode"보통";
            if (idx == 4) return unicode"희귀";
            if (idx == 5) return unicode"희귀";
            if (idx == 6) return unicode"영웅";
            if (idx == 7) return unicode"전설";
        }
        if (part == 4) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"흔함";
            if (idx == 3) return unicode"보통";
            if (idx == 4) return unicode"보통";
            if (idx == 5) return unicode"희귀";
            if (idx == 6) return unicode"희귀";
            if (idx == 7) return unicode"희귀";
            if (idx == 8) return unicode"영웅";
            if (idx == 9) return unicode"전설";
        }
        if (part == 5) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"흔함";
            if (idx == 3) return unicode"보통";
            if (idx == 4) return unicode"보통";
            if (idx == 5) return unicode"보통";
            if (idx == 6) return unicode"희귀";
            if (idx == 7) return unicode"영웅";
            if (idx == 8) return unicode"전설";
        }
        if (part == 6) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"흔함";
            if (idx == 3) return unicode"보통";
            if (idx == 4) return unicode"보통";
            if (idx == 5) return unicode"보통";
            if (idx == 6) return unicode"희귀";
            if (idx == 7) return unicode"희귀";
            if (idx == 8) return unicode"영웅";
            if (idx == 9) return unicode"전설";
        }
        if (part == 7) {
            if (idx == 0) return unicode"흔함";
            if (idx == 1) return unicode"흔함";
            if (idx == 2) return unicode"흔함";
            if (idx == 3) return unicode"보통";
            if (idx == 4) return unicode"보통";
            if (idx == 5) return unicode"희귀";
            if (idx == 6) return unicode"희귀";
            if (idx == 7) return unicode"영웅";
            if (idx == 8) return unicode"전설";
        }
        revert UnknownTrait(part, idx);
    }
}
