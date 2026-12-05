// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {PenguinDna} from "../src/PenguinDna.sol";
import {PenguinTraits} from "../src/generated/PenguinTraits.sol";

/// Solidity의 DNA 해석이 프론트(decode.ts)와 같은지. 기대값은 npm run gen:contracts가 JS로 만든 fixture
contract PenguinDnaTest is Test {
    string json;

    function setUp() public {
        json = vm.readFile("test/fixtures/traits.json");
    }

    function test_pick_matchesJs_forEveryPartTierGene() public view {
        uint256[] memory table = vm.parseJsonUintArray(json, ".pickTable");
        uint256 i;
        for (uint256 part; part < PenguinTraits.PARTS; ++part) {
            for (uint8 tier; tier < 3; ++tier) {
                for (uint256 gene; gene < 100; ++gene) {
                    assertEq(PenguinDna.pick(part, gene, tier), table[i++]);
                }
            }
        }
        assertEq(i, table.length);
    }

    function test_traitIndexes_matchesJs_forSampleDnas() public view {
        string[] memory dnas = vm.parseJsonStringArray(json, ".dnas");
        uint256[] memory grades = vm.parseJsonUintArray(json, ".grades");
        uint256[] memory indexes = vm.parseJsonUintArray(json, ".indexes");
        for (uint256 i; i < dnas.length; ++i) {
            uint8[8] memory got = PenguinDna.traitIndexes(uint64(vm.parseUint(dnas[i])), uint8(grades[i]));
            for (uint256 part; part < 8; ++part) {
                assertEq(got[part], indexes[i * 8 + part], dnas[i]);
            }
        }
    }

    function testFuzz_geneAt_readsTwoDigits(uint64 dna, uint8 i) public pure {
        dna = uint64(bound(dna, 0, 1e16 - 1));
        i = uint8(bound(i, 0, 7));
        // 문자열로 16자리 만들어 2자리 잘라 읽은 값과 같아야 한다
        string memory s = vm.toString(uint256(dna) + 1e16); // "1" + 16자리
        bytes memory b = bytes(s);
        uint256 want = (uint8(b[1 + 2 * i]) - 48) * 10 + (uint8(b[2 + 2 * i]) - 48);
        assertEq(PenguinDna.geneAt(dna, i), want);
    }

    function test_weightTables_sumTo100() public pure {
        bytes memory counts = PenguinTraits.COUNTS;
        bytes memory w = PenguinTraits.WEIGHTS;
        uint256 start;
        for (uint256 part; part < counts.length; ++part) {
            uint256 count = uint8(counts[part]);
            for (uint256 tier; tier < 3; ++tier) {
                uint256 sum;
                for (uint256 k; k < count; ++k) {
                    sum += uint8(w[start + tier * count + k]);
                }
                assertEq(sum, 100);
            }
            start += count * 3;
        }
        assertEq(start, w.length);
    }
}
