// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {PenguinClaw} from "../src/PenguinClaw.sol";
import {VRFConsumerCoordinatorOnly} from "../src/VRFConsumerCoordinatorOnly.sol";
import {BaseTest} from "./Base.t.sol";

/// 같은 트랜잭션에서 결과를 보고 마음에 안 들면 되돌리려는 공격 컨트랙트
contract PeekAndRevert {
    PenguinClaw immutable claw;

    constructor(PenguinClaw c) {
        claw = c;
    }

    function playOnlyIfWin() external {
        uint256 before = claw.balanceOf(address(this));
        claw.play();
        // 결과는 이 트랜잭션에 없으므로 항상 여기서 되돌아간다
        require(claw.balanceOf(address(this)) > before, "no result yet");
    }
}

/// 받은 토큰이 전설이 아니면 받기를 거부해 콜백을 실패시키려는 컨트랙트 (_safeMint를 썼다면 리롤이 됐을 공격)
contract RejectUnlessLegend {
    PenguinClaw immutable claw;
    uint256 public rejected;

    constructor(PenguinClaw c) {
        claw = c;
    }

    function play() external returns (uint256) {
        return claw.play();
    }

    function onERC721Received(address, address, uint256 tokenId, bytes calldata) external returns (bytes4) {
        ++rejected;
        if (claw.gradeOf(tokenId) != 2) revert("not legendary, reroll");
        return this.onERC721Received.selector;
    }
}

contract AttacksTest is BaseTest {
    function test_peekInSameTx_neverSeesResult() public {
        PeekAndRevert attacker = new PeekAndRevert(claw);
        vm.expectRevert("no result yet");
        attacker.playOnlyIfWin();
        // 되돌아간 판은 기록도 남지 않는다 (한도·요청 모두 원상태)
        (,, uint16 today,, uint256 pending) = claw.playerInfo(address(attacker));
        assertEq(today, 0);
        assertEq(pending, 0);
    }

    function test_rejectingReceiver_cannotFailCallback() public {
        RejectUnlessLegend attacker = new RejectUnlessLegend(claw);
        uint256 id = attacker.play();
        // 일반 등급 당첨: 받는 쪽이 거부하려 해도 _mint는 받는 쪽을 부르지 않는다
        assertTrue(_fulfill(id, CATCH, COMMON, 1), unicode"콜백 성공");
        assertEq(claw.ownerOf(1), address(attacker));
        assertEq(attacker.rejected(), 0, unicode"onERC721Received가 불리지 않았다");
        (uint16 pity, uint32 plays,,, uint256 pending) = claw.playerInfo(address(attacker));
        assertEq(plays, 1);
        assertEq(pity, 1);
        assertEq(pending, 0);
    }

    function test_onlyCoordinatorCanFulfill() public {
        uint256 id = _play(alice);
        uint256[] memory words = new uint256[](3);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(VRFConsumerCoordinatorOnly.OnlyCoordinatorCanFulfill.selector, alice, address(vrf))
        );
        claw.rawFulfillRandomWords(id, words);
    }

    function test_cannotReplayWhileWaiting_noCancelPath() public {
        uint256 id = _play(alice);
        // 콜백을 기다리는 동안 다시 요청해 unicode"좋은 쪽"을 고를 수 없다
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.PlayInFlight.selector, id));
        claw.play();
        // 운영자 정리도 1시간 전에는 불가 (멤풀에 보인 콜백을 막을 수 없다)
        vm.prank(claw.owner());
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.NotStuckYet.selector, uint64(block.timestamp)));
        claw.clearStuckPlay(alice);
    }

    /// 운영자가 코디네이터를 자기 주소로 바꾸고 난수를 직접 넣어 결과를 고르려는 공격 (docs/review-2026-12.md 2-5)
    function test_ownerCannotSwapCoordinator_toPickResult() public {
        address op = claw.owner();
        uint256 id = _play(op);
        uint256[] memory words = new uint256[](3);
        (words[0], words[1], words[2]) = (CATCH, LEGEND, 1234);

        vm.startPrank(op);
        vm.expectRevert(
            abi.encodeWithSelector(VRFConsumerCoordinatorOnly.OnlyCoordinatorCanMigrate.selector, op, address(vrf))
        );
        claw.setCoordinator(op);
        // 코디네이터가 그대로라 직접 넣는 것도 막힌다
        vm.expectRevert(
            abi.encodeWithSelector(VRFConsumerCoordinatorOnly.OnlyCoordinatorCanFulfill.selector, op, address(vrf))
        );
        claw.rawFulfillRandomWords(id, words);
        vm.stopPrank();

        assertEq(address(claw.s_vrfCoordinator()), address(vrf));
        assertEq(claw.totalMinted(), 0);
        (,,,, uint256 pending) = claw.playerInfo(op);
        assertEq(pending, id, unicode"판은 진짜 코디네이터의 콜백을 그대로 기다린다");
    }

    /// 코디네이터 이전(VRFCoordinatorV2_5.migrate)은 코디네이터가 컨슈머의 setCoordinator를 직접 부르므로 그대로 된다
    function test_coordinatorCanMigrate_thenOnlyNewCoordinatorFulfills() public {
        address next = makeAddr("nextCoordinator");
        vm.prank(address(vrf));
        claw.setCoordinator(next);
        assertEq(address(claw.s_vrfCoordinator()), next);

        uint256[] memory words = new uint256[](3);
        vm.prank(address(vrf));
        vm.expectRevert(
            abi.encodeWithSelector(VRFConsumerCoordinatorOnly.OnlyCoordinatorCanFulfill.selector, address(vrf), next)
        );
        claw.rawFulfillRandomWords(1, words);

        // 이전된 뒤에도 owner는 못 바꾼다
        vm.prank(claw.owner());
        vm.expectRevert(
            abi.encodeWithSelector(VRFConsumerCoordinatorOnly.OnlyCoordinatorCanMigrate.selector, claw.owner(), next)
        );
        claw.setCoordinator(address(vrf));
    }

    function test_setCoordinator_rejectsZeroAddress() public {
        vm.prank(address(vrf));
        vm.expectRevert(VRFConsumerCoordinatorOnly.ZeroAddress.selector);
        claw.setCoordinator(address(0));
    }
}
