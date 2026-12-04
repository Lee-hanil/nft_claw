// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test, Vm} from "forge-std/Test.sol";
import {VRFCoordinatorV2_5Mock} from "@chainlink/contracts/src/v0.8/vrf/mocks/VRFCoordinatorV2_5Mock.sol";
import {PenguinClaw} from "../src/PenguinClaw.sol";

/// VRF Mock 코디네이터 + PenguinClaw 준비, 원하는 난수로 콜백을 보내는 도우미
abstract contract BaseTest is Test {
    bytes32 constant KEY_HASH = keccak256("test-key");
    uint16 constant CONFIRMATIONS = 3;
    uint32 constant CALLBACK_GAS = 300_000;
    uint16 constant DAILY = 50;
    uint32 constant GLOBAL_DAILY = 1000;

    // 원하는 결과를 내는 난수
    uint256 constant CATCH = 0; // 0 % 10000 < 3000
    uint256 constant MISS = 9_999;
    uint256 constant COMMON = 0; // % 100000 < 89900
    uint256 constant RARE = 89_900;
    uint256 constant LEGEND = 99_900;
    uint256 constant PITY_RARE = 0; // % 10100 < 10000
    uint256 constant PITY_LEGEND = 10_000;

    VRFCoordinatorV2_5Mock vrf;
    PenguinClaw claw;
    uint256 subId;
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    event PlayRequested(address indexed player, uint256 indexed requestId);
    event PlayResolved(
        address indexed player, uint256 indexed requestId, bool win, uint8 grade, uint64 dna, uint256 tokenId, bool pity
    );
    event PlayCleared(address indexed player, uint256 indexed requestId);
    event Locked(uint256 tokenId);

    function setUp() public virtual {
        vm.warp(1_790_000_000);
        // 요금 계산은 테스트와 무관하므로 최소로
        vrf = new VRFCoordinatorV2_5Mock(1, 1, 1e18);
        subId = vrf.createSubscription();
        vrf.fundSubscription(subId, 1e27);
        claw = new PenguinClaw(address(vrf), KEY_HASH, subId, CONFIRMATIONS, CALLBACK_GAS, false, DAILY, GLOBAL_DAILY);
        vrf.addConsumer(subId, address(claw));
    }

    function _play(address who) internal returns (uint256 id) {
        vm.prank(who);
        id = claw.play();
    }

    /// Mock 코디네이터로 콜백. 콜백이 성공했는지 돌려준다 (실제 코디네이터처럼 실패해도 revert하지 않음)
    function _fulfill(uint256 id, uint256 w0, uint256 w1, uint256 w2) internal returns (bool success) {
        uint256[] memory words = new uint256[](3);
        (words[0], words[1], words[2]) = (w0, w1, w2);
        vm.recordLogs();
        vrf.fulfillRandomWordsWithOverride(id, address(claw), words);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32 sig = keccak256("RandomWordsFulfilled(uint256,uint256,uint256,uint96,bool,bool,bool)");
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter == address(vrf) && logs[i].topics[0] == sig) {
                (,,, success,) = abi.decode(logs[i].data, (uint256, uint96, bool, bool, bool));
                return success;
            }
        }
        revert(unicode"RandomWordsFulfilled 없음");
    }

    function _playAndFulfill(address who, uint256 w0, uint256 w1, uint256 w2) internal returns (uint256 id) {
        id = _play(who);
        assertTrue(_fulfill(id, w0, w1, w2), unicode"콜백은 실패하면 안 된다");
    }
}
