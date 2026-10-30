// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PenguinTraits} from "./generated/PenguinTraits.sol";

/// @title DNA → 특성
/// @notice 프론트 src/lib/dna/decode.ts와 같은 결과. 특성은 저장하지 않고 DNA와 등급에서 매번 계산한다.
library PenguinDna {
    /// i번째 유전자(0~99) = DNA의 (2i, 2i+1)번째 자리
    function geneAt(uint64 dna, uint256 i) internal pure returns (uint256) {
        return (uint256(dna) / 10 ** (14 - 2 * i)) % 100;
    }

    /// 유전자 값을 등급 풀(tier)의 누적 가중치 구간에 넣어 특성 인덱스를 고른다
    function pick(uint256 part, uint256 gene, uint8 tier) internal pure returns (uint256) {
        bytes memory counts = PenguinTraits.COUNTS;
        bytes memory weights = PenguinTraits.WEIGHTS;
        uint256 start = 0;
        for (uint256 p; p < part; ++p) {
            start += uint8(counts[p]) * 3;
        }
        uint256 count = uint8(counts[part]);
        start += uint256(tier) * count;
        uint256 acc = 0;
        for (uint256 i; i < count; ++i) {
            acc += uint8(weights[start + i]);
            if (gene < acc) return i;
        }
        return count - 1; // 표가 올바르면 도달하지 않음
    }

    /// 부위 순서대로 특성 인덱스 8개 (decodeDnaIndexes와 같음)
    function traitIndexes(uint64 dna, uint8 grade) internal pure returns (uint8[8] memory out) {
        for (uint256 part; part < PenguinTraits.PARTS; ++part) {
            // forge-lint: disable-next-line(unsafe-typecast) 특성 인덱스는 부위별 특성 수(최대 10) 미만
            out[part] = uint8(pick(part, geneAt(dna, part), grade));
        }
    }
}
