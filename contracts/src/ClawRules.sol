// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title 뽑기 판정 규칙
/// @notice 프론트 src/lib/gacha/engine.ts·config.ts와 같은 규칙을 정수로 계산한다.
///         순수 함수라 누구나 VRF 난수를 넣어 결과를 다시 계산해 볼 수 있다.
library ClawRules {
    /// 집게 성공 30.00%
    uint256 internal constant CATCH_BPS = 3_000;
    uint256 internal constant BPS = 10_000;
    /// 등급 확률: 일반 89.9% / 레어 10% / 전설 0.1% (합 100,000)
    uint256 internal constant COMMON = 89_900;
    uint256 internal constant RARE = 10_000;
    uint256 internal constant LEGEND = 100;
    uint256 internal constant RARITY_TOTAL = COMMON + RARE + LEGEND;
    /// 레어 미만이 199판 이어지면 200번째 판은 성공 + 레어 이상
    uint16 internal constant PITY_LIMIT = 200;
    /// DNA 16자리
    uint256 internal constant DNA_MOD = 1e16;

    uint8 internal constant GRADE_COMMON = 0;
    uint8 internal constant GRADE_RARE = 1;
    uint8 internal constant GRADE_LEGENDARY = 2;

    /// VRF 난수 3개: [0] 집게, [1] 등급, [2] DNA
    uint32 internal constant NUM_WORDS = 3;

    struct Result {
        bool win;
        uint8 grade;
        uint64 dna;
        bool pity;
    }

    /// @param pityCount 이 판 직전까지 레어 미만이 이어진 횟수
    function judge(uint16 pityCount, uint256 w0, uint256 w1, uint256 w2) internal pure returns (Result memory r) {
        r.pity = pityCount + 1 >= PITY_LIMIT;
        if (r.pity) {
            // 천장: 레어 이상만 놓고 비율(10 : 0.1)을 유지한 채 다시 굴린다
            r.win = true;
            r.grade = w1 % (RARE + LEGEND) < RARE ? GRADE_RARE : GRADE_LEGENDARY;
        } else {
            r.win = w0 % BPS < CATCH_BPS;
            if (!r.win) return r;
            uint256 x = w1 % RARITY_TOTAL;
            r.grade = x < COMMON ? GRADE_COMMON : x < COMMON + RARE ? GRADE_RARE : GRADE_LEGENDARY;
        }
        // forge-lint: disable-next-line(unsafe-typecast) 10**16 미만이라 uint64(최대 1.8e19)에 들어간다
        r.dna = uint64(w2 % DNA_MOD);
    }

    /// 레어 이상이 나오면 0, 아니면 +1
    function nextPity(uint16 pityCount, Result memory r) internal pure returns (uint16) {
        return r.win && r.grade != GRADE_COMMON ? 0 : pityCount + 1;
    }
}
