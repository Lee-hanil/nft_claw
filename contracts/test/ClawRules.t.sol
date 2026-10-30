// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {ClawRules} from "../src/ClawRules.sol";

/// 판정 규칙: 퍼즈로 규칙 자체를, 통계 테스트로 확률을 확인한다
contract ClawRulesTest is Test {
    uint16 constant LAST_BEFORE_PITY = ClawRules.PITY_LIMIT - 1;

    function judge(uint16 pity, uint256 w0, uint256 w1, uint256 w2) internal pure returns (ClawRules.Result memory) {
        return ClawRules.judge(pity, w0, w1, w2);
    }

    /// 통계 테스트용: 외부 호출로 감싸 호출마다 메모리를 새로 쓴다 (반복문에서 구조체가 쌓이면 메모리 가스가 폭발)
    function gradeOf(uint16 pity, uint256 w1) external pure returns (uint8) {
        return ClawRules.judge(pity, 0, w1, 0).grade;
    }

    // ── 퍼즈: 규칙 ───────────────────────────────────────────

    function testFuzz_normalPlay_followsTable(uint16 pity, uint256 w0, uint256 w1, uint256 w2) public pure {
        pity = uint16(bound(pity, 0, LAST_BEFORE_PITY - 1));
        ClawRules.Result memory r = judge(pity, w0, w1, w2);

        assertFalse(r.pity, unicode"199 미만이면 천장 아님");
        assertEq(r.win, w0 % 10_000 < 3_000, unicode"집게 성공 = w0 % 10000 < 3000");
        if (!r.win) {
            assertEq(r.dna, 0, unicode"실패면 DNA 없음");
            return;
        }
        uint256 x = w1 % 100_000;
        uint8 want = x < 89_900 ? 0 : x < 99_900 ? 1 : 2;
        assertEq(r.grade, want, unicode"등급 구간");
        assertEq(r.dna, w2 % 1e16, "DNA = w2 % 10^16");
    }

    function testFuzz_pityPlay_alwaysRarePlus(uint256 w0, uint256 w1, uint256 w2) public pure {
        ClawRules.Result memory r = judge(LAST_BEFORE_PITY, w0, w1, w2);
        assertTrue(r.pity && r.win, unicode"200번째 판은 무조건 성공");
        assertGt(r.grade, 0, unicode"천장은 레어 이상");
        assertEq(r.grade == 2, w1 % 10_100 >= 10_000, unicode"천장 레어:전설 = 10000:100");
        assertLt(r.dna, 1e16);
    }

    function testFuzz_nextPity_staysInRange(uint16 pity, uint256 w0, uint256 w1, uint256 w2) public pure {
        pity = uint16(bound(pity, 0, LAST_BEFORE_PITY));
        ClawRules.Result memory r = judge(pity, w0, w1, w2);
        uint16 next = ClawRules.nextPity(pity, r);
        if (r.win && r.grade > 0) assertEq(next, 0, unicode"레어 이상이면 0으로");
        else assertEq(next, pity + 1, unicode"아니면 +1");
        assertLe(next, LAST_BEFORE_PITY, unicode"천장 카운터는 199를 넘지 않는다");
    }

    /// forge-config: default.fuzz.runs = 64
    function testFuzz_streakOfBelowRare_neverExceeds199(uint256 seed) public pure {
        uint16 pity;
        uint256 streak;
        for (uint256 i; i < 3_000; ++i) {
            (uint256 w0, uint256 w1, uint256 w2) = _words(seed, i);
            ClawRules.Result memory r = judge(pity, w0, w1, w2);
            pity = ClawRules.nextPity(pity, r);
            streak = r.win && r.grade > 0 ? 0 : streak + 1;
            assertLe(streak, LAST_BEFORE_PITY);
            assertEq(pity, streak);
        }
    }

    // ── 통계: 확률 ───────────────────────────────────────────

    function test_distribution_catchAndGrade() public view {
        uint256 n = 200_000;
        uint256 catches;
        uint256[3] memory grades;
        for (uint256 i; i < n; ++i) {
            (uint256 w0, uint256 w1,) = _words(1, i);
            if (w0 % 10_000 < 3_000) ++catches;
            ++grades[this.gradeOf(0, w1)]; // w0 = 0 → 성공, 등급만 본다
        }
        _assertRate(catches, n, 3_000, 10_000, unicode"집게 30%");
        _assertRate(grades[0], n, 89_900, 100_000, unicode"일반 89.9%");
        _assertRate(grades[1], n, 10_000, 100_000, unicode"레어 10%");
        _assertRate(grades[2], n, 100, 100_000, unicode"전설 0.1%");
    }

    function test_distribution_pityGrade() public view {
        uint256 n = 200_000;
        uint256 legends;
        for (uint256 i; i < n; ++i) {
            (, uint256 w1,) = _words(2, i);
            if (this.gradeOf(LAST_BEFORE_PITY, w1) == 2) ++legends;
        }
        _assertRate(legends, n, 100, 10_100, unicode"천장 전설 = 100/10100");
    }

    // ── 도우미 ────────────────────────────────────────────────

    function _words(uint256 seed, uint256 i) internal pure returns (uint256, uint256, uint256) {
        uint256 h = _hash(seed, i);
        return (h, _hash(h, 1), _hash(h, 2));
    }

    /// keccak256(a, b). 스크래치 영역(0x00~0x3f)만 써서 반복문에서 메모리가 늘지 않는다
    function _hash(uint256 a, uint256 b) internal pure returns (uint256 r) {
        assembly ("memory-safe") {
            mstore(0x00, a)
            mstore(0x20, b)
            r := keccak256(0x00, 0x40)
        }
    }

    /// hits/n 이 num/den ± 5σ 안인지 (σ = sqrt(p(1-p)/n)). 정수로: (hits·den − n·num)² ≤ 25·n·num·(den−num)
    function _assertRate(uint256 hits, uint256 n, uint256 num, uint256 den, string memory label) internal pure {
        int256 diff = int256(hits * den) - int256(n * num);
        uint256 sq = uint256(diff * diff);
        assertLe(sq, 25 * n * num * (den - num), label);
    }
}
