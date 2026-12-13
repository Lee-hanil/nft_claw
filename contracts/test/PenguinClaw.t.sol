// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IERC4906} from "@openzeppelin/contracts/interfaces/IERC4906.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Vm} from "forge-std/Vm.sol";
import {PenguinClaw} from "../src/PenguinClaw.sol";
import {PenguinTraits} from "../src/generated/PenguinTraits.sol";
import {BaseTest} from "./Base.t.sol";

contract PenguinClawTest is BaseTest {
    // ── 컬렉션 이름 (배포 후 바꿀 수 없으므로 테스트로 고정) ──────────

    function test_nameAndSymbol() public view {
        assertEq(claw.name(), "Pengrab");
        assertEq(claw.symbol(), "PGRAB");
    }

    // ── 플레이 · 판정 ─────────────────────────────────────────

    function test_play_requestsAndMarksInFlight() public {
        vm.expectEmit(true, false, false, false, address(claw));
        emit PlayRequested(alice, 0);
        uint256 id = _play(alice);
        assertEq(claw.inFlightRequest(alice), id);
        (address player, uint64 at) = claw.requests(id);
        assertEq(player, alice);
        assertEq(at, block.timestamp);
        // play 트랜잭션 안에서는 아무것도 정해지지 않는다
        assertEq(claw.balanceOf(alice), 0);
        (, uint32 plays, uint16 today,,) = claw.playerInfo(alice);
        assertEq(plays, 0);
        assertEq(today, 1);
    }

    function test_play_revertsWhileInFlight() public {
        uint256 id = _play(alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.PlayInFlight.selector, id));
        claw.play();
        // 다른 주소는 상관없다
        _play(bob);
    }

    function test_win_mintsLockedTokenWithDna() public {
        uint256 id = _play(alice);
        uint256 w2 = 123 * 1e16 + 4_512_345_678_901_234; // % 10^16 → 4512345678901234
        vm.expectEmit(address(claw));
        emit Locked(1);
        vm.expectEmit(address(claw));
        emit PlayResolved(alice, id, true, 1, 4_512_345_678_901_234, 1, false);
        assertTrue(_fulfill(id, CATCH, RARE, w2));

        assertEq(claw.ownerOf(1), alice);
        assertEq(claw.totalMinted(), 1);
        assertEq(claw.dnaOf(1), 4_512_345_678_901_234);
        assertEq(claw.gradeOf(1), 1);
        assertTrue(claw.locked(1));
        assertEq(claw.inFlightRequest(alice), 0);
        (uint16 pity, uint32 plays,,,) = claw.playerInfo(alice);
        assertEq(pity, 0, unicode"레어면 천장 초기화");
        assertEq(plays, 1);
    }

    function test_miss_noMint_pityUp() public {
        uint256 id = _play(alice);
        vm.expectEmit(address(claw));
        emit PlayResolved(alice, id, false, 0, 0, 0, false);
        assertTrue(_fulfill(id, MISS, LEGEND, 42));
        assertEq(claw.balanceOf(alice), 0);
        (uint16 pity, uint32 plays,,,) = claw.playerInfo(alice);
        assertEq(pity, 1);
        assertEq(plays, 1);
    }

    function test_commonWin_stillCountsTowardPity() public {
        _playAndFulfill(alice, CATCH, COMMON, 7);
        assertEq(claw.balanceOf(alice), 1);
        (uint16 pity,,,,) = claw.playerInfo(alice);
        assertEq(pity, 1);
    }

    function test_pity_200thPlayIsForcedRarePlus() public {
        vm.prank(claw.owner());
        claw.setDailyLimit(500);
        for (uint256 i; i < 199; ++i) {
            _playAndFulfill(alice, MISS, 0, 0);
        }
        (uint16 pity,,,,) = claw.playerInfo(alice);
        assertEq(pity, 199);

        uint256 id = _play(alice);
        vm.expectEmit(address(claw));
        emit PlayResolved(alice, id, true, 2, 5, 1, true);
        // 집게 난수가 실패 쪽이어도 성공, 등급 난수는 천장 구간으로 해석
        assertTrue(_fulfill(id, MISS, PITY_LEGEND, 5));
        (pity,,,,) = claw.playerInfo(alice);
        assertEq(pity, 0);
    }

    /// 콜백 결과가 previewJudge(누구나 부를 수 있는 순수 함수)와 같다 → 난수만 있으면 결과를 검증할 수 있다
    function testFuzz_resolvedResult_matchesPreview(uint256 w0, uint256 w1, uint256 w2) public {
        (bool win, uint8 grade, uint64 dna, bool pity) = claw.previewJudge(0, [w0, w1, w2]);
        uint256 id = _play(alice);
        vm.expectEmit(address(claw));
        emit PlayResolved(alice, id, win, grade, dna, win ? 1 : 0, pity);
        assertTrue(_fulfill(id, w0, w1, w2));
        if (win) assertEq(claw.dnaOf(1), dna);
    }

    function test_unknownRequest_isIgnoredWithoutRevert() public {
        uint256 id = _play(alice);
        uint256[] memory words = new uint256[](3);
        vm.prank(address(vrf));
        claw.rawFulfillRandomWords(id + 1000, words);
        assertEq(claw.inFlightRequest(alice), id);
    }

    // ── 하루 한도 ─────────────────────────────────────────────

    function test_dailyLimit_50PerDay_thenResetsNextUtcDay() public {
        for (uint256 i; i < DAILY; ++i) {
            _playAndFulfill(alice, MISS, 0, 0);
        }
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.DailyLimitReached.selector, DAILY));
        claw.play();

        (,, uint16 today, uint16 limit,) = claw.playerInfo(alice);
        assertEq(today, DAILY);
        assertEq(limit, DAILY);

        vm.warp((block.timestamp / 1 days + 1) * 1 days); // 다음날 00:00 UTC
        (,, today,,) = claw.playerInfo(alice);
        assertEq(today, 0);
        _play(alice);
    }

    function test_dailyLimit_ownerCanChange_zeroBlocksNewPlays() public {
        uint256 id = _play(alice);
        vm.prank(claw.owner());
        claw.setDailyLimit(0);
        // 진행 중인 판은 그대로 판정된다
        assertTrue(_fulfill(id, CATCH, COMMON, 1));
        assertEq(claw.balanceOf(alice), 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.DailyLimitReached.selector, 0));
        claw.play();
    }

    // ── 전체 합산 하루 한도 ─────────────────────────────────────

    event GlobalDailyLimitChanged(uint32 limit);

    /// 주소를 바꿔도 모두 합쳐 하루 한도를 넘을 수 없다 (지갑을 늘려 구독 LINK를 소진시키는 것 방지)
    function test_globalDailyLimit_acrossAddresses_thenResetsNextUtcDay() public {
        address carol = makeAddr("carol");
        vm.expectEmit(address(claw));
        emit GlobalDailyLimitChanged(2);
        vm.prank(claw.owner());
        claw.setGlobalDailyLimit(2);

        _play(alice);
        _play(bob);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.GlobalDailyLimitReached.selector, uint32(2)));
        claw.play();

        (uint32 used, uint32 limit) = claw.globalPlayInfo();
        assertEq(used, 2);
        assertEq(limit, 2);
        // 막힌 판은 그 주소의 하루 판 수도 쓰지 않는다
        (,, uint16 carolToday,, uint256 carolPending) = claw.playerInfo(carol);
        assertEq(carolToday, 0);
        assertEq(carolPending, 0);

        vm.warp((block.timestamp / 1 days + 1) * 1 days); // 다음날 00:00 UTC
        (used,) = claw.globalPlayInfo();
        assertEq(used, 0);
        _play(carol);
        (used,) = claw.globalPlayInfo();
        assertEq(used, 1);
    }

    /// 주소당 한도가 먼저 걸리면 그 오류가 나오고, 전체 판 수는 늘지 않는다
    function test_globalDailyLimit_perAddressLimitCheckedFirst() public {
        vm.prank(claw.owner());
        claw.setDailyLimit(1);
        _playAndFulfill(alice, MISS, COMMON, 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.DailyLimitReached.selector, uint16(1)));
        claw.play();
        (uint32 used,) = claw.globalPlayInfo();
        assertEq(used, 1);
    }

    /// 0이면 전체 멈춤. 진행 중인 판은 그대로 판정된다
    function test_globalDailyLimit_zeroStopsNewPlays() public {
        uint256 id = _play(alice);
        vm.prank(claw.owner());
        claw.setGlobalDailyLimit(0);
        assertTrue(_fulfill(id, CATCH, COMMON, 1));
        assertEq(claw.balanceOf(alice), 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.GlobalDailyLimitReached.selector, uint32(0)));
        claw.play();
    }

    function test_globalDailyLimit_setByConstructor() public view {
        assertEq(claw.globalDailyLimit(), GLOBAL_DAILY);
        (uint32 used, uint32 limit) = claw.globalPlayInfo();
        assertEq(used, 0);
        assertEq(limit, GLOBAL_DAILY);
    }

    function test_ownerOnly_settings() public {
        vm.startPrank(alice);
        vm.expectRevert("Only callable by owner");
        claw.setDailyLimit(1);
        vm.expectRevert("Only callable by owner");
        claw.setGlobalDailyLimit(1);
        vm.expectRevert("Only callable by owner");
        claw.setSubscriptionId(1);
        vm.expectRevert("Only callable by owner");
        claw.setCallbackGasLimit(500_000);
        vm.expectRevert("Only callable by owner");
        claw.setImageBaseURI("x");
        vm.expectRevert("Only callable by owner");
        claw.clearStuckPlay(bob);
        vm.stopPrank();
    }

    function test_callbackGasLimit_hasFloor() public {
        vm.prank(claw.owner());
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.CallbackGasTooLow.selector, 200_000));
        claw.setCallbackGasLimit(199_999);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.CallbackGasTooLow.selector, 200_000));
        new PenguinClaw(address(vrf), KEY_HASH, subId, CONFIRMATIONS, 100_000, false, DAILY, GLOBAL_DAILY);
    }

    // ── 콜백 가스 ─────────────────────────────────────────────

    /// 가장 비싼 경우(새 플레이어의 첫 당첨 = 저장 슬롯을 처음 쓰는 경우)도 MIN_CALLBACK_GAS 안에 여유 있게 들어간다
    function test_callbackGas_worstCase() public {
        uint256 id = _play(alice);
        uint256[] memory words = new uint256[](3);
        (words[0], words[1], words[2]) = (CATCH, LEGEND, 9_999_999_999_999_999);
        vm.prank(address(vrf));
        uint256 before = gasleft();
        claw.rawFulfillRandomWords(id, words);
        uint256 used = before - gasleft();
        emit log_named_uint("callback gas (worst case)", used);
        assertLt(used, (uint256(claw.MIN_CALLBACK_GAS()) * 3) / 4, unicode"하한의 75% 미만");
    }

    // ── 소울바운드 (ERC-5192) ─────────────────────────────────

    function test_soulbound_transfersAndApprovalsRevert() public {
        _playAndFulfill(alice, CATCH, COMMON, 1);
        vm.startPrank(alice);
        vm.expectRevert(PenguinClaw.Soulbound.selector);
        claw.transferFrom(alice, bob, 1);
        vm.expectRevert(PenguinClaw.Soulbound.selector);
        claw.safeTransferFrom(alice, bob, 1);
        vm.expectRevert(PenguinClaw.Soulbound.selector);
        claw.safeTransferFrom(alice, bob, 1, "");
        vm.expectRevert(PenguinClaw.Soulbound.selector);
        claw.approve(bob, 1);
        vm.expectRevert(PenguinClaw.Soulbound.selector);
        claw.setApprovalForAll(bob, true);
        vm.stopPrank();
        assertEq(claw.ownerOf(1), alice);
    }

    function test_burn_ownerOnly_clearsToken() public {
        _playAndFulfill(alice, CATCH, RARE, 77);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InsufficientApproval.selector, bob, 1));
        claw.burn(1);

        vm.prank(alice);
        claw.burn(1);
        assertEq(claw.balanceOf(alice), 0);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 1));
        claw.ownerOf(1);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 1));
        claw.dnaOf(1);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 1));
        claw.tokenURI(1);
        // 번호는 다시 쓰지 않는다
        _playAndFulfill(alice, CATCH, COMMON, 1);
        assertEq(claw.ownerOf(2), alice);
    }

    function test_locked_revertsForMissingToken() public {
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 1));
        claw.locked(1);
    }

    function test_supportsInterface() public view {
        assertTrue(claw.supportsInterface(0xb45a3c0e), "ERC-5192");
        assertTrue(claw.supportsInterface(0x80ac58cd), "ERC-721");
        assertTrue(claw.supportsInterface(0x5b5e139f), "ERC-721 Metadata");
        assertTrue(claw.supportsInterface(0x01ffc9a7), "ERC-165");
        assertTrue(claw.supportsInterface(0x49064906), "ERC-4906");
        assertFalse(claw.supportsInterface(0xffffffff));
    }

    // ── 메타데이터 ────────────────────────────────────────────

    function test_tokenURI_onchainJsonWithTraits() public {
        // DNA 전부 0, 일반 → 부위마다 일반 풀 첫 특성
        _playAndFulfill(alice, CATCH, COMMON, 0);
        string memory attrs =
            unicode'{"trait_type":"등급","value":"일반"},{"trait_type":"DNA","value":"0000000000000000"}';
        for (uint256 part; part < 8; ++part) {
            attrs = string.concat(
                attrs,
                ',{"trait_type":"',
                PenguinTraits.partLabel(part),
                '","value":"',
                PenguinTraits.variantName(part, claw.traitsOf(1)[part]),
                '"}'
            );
        }
        string memory json = string.concat(unicode'{"name":"펭귄 #1","attributes":[', attrs, "]}");
        assertEq(claw.tokenURI(1), string.concat("data:application/json;base64,", Base64.encode(bytes(json))));

        vm.prank(claw.owner());
        claw.setImageBaseURI("https://example.test/penguin/");
        json = string.concat(
            unicode'{"name":"펭귄 #1","image":"https://example.test/penguin/1","attributes":[', attrs, "]}"
        );
        assertEq(claw.tokenURI(1), string.concat("data:application/json;base64,", Base64.encode(bytes(json))));
    }

    /// 3-13: 이미지 주소가 바뀌면 민팅된 범위 전체에 ERC-4906 BatchMetadataUpdate
    function test_setImageBaseURI_emitsBatchMetadataUpdate() public {
        address owner = claw.owner();
        _playAndFulfill(alice, CATCH, COMMON, 1);
        _playAndFulfill(bob, CATCH, RARE, 2);
        assertEq(claw.totalMinted(), 2);

        vm.expectEmit(address(claw));
        emit IERC4906.BatchMetadataUpdate(1, 2);
        vm.prank(owner);
        claw.setImageBaseURI("https://example.test/penguin/");

        // 소각해도 범위는 민팅된 번호 끝까지 (빈 번호는 마켓이 건너뛴다)
        vm.prank(alice);
        claw.burn(1);
        vm.expectEmit(address(claw));
        emit IERC4906.BatchMetadataUpdate(1, 2);
        vm.prank(owner);
        claw.setImageBaseURI("https://example.test/v2/");
    }

    function test_setImageBaseURI_noBatchUpdateBeforeAnyMint() public {
        vm.recordLogs();
        vm.prank(claw.owner());
        claw.setImageBaseURI("https://example.test/penguin/");
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1, unicode"ImageBaseURIChanged만");
        assertEq(logs[0].topics[0], PenguinClaw.ImageBaseURIChanged.selector);
    }

    /// 3-14: JSON을 깨는 문자가 든 이미지 주소는 설정할 수 없다 (tokenURI JSON이 늘 유효)
    function test_setImageBaseURI_rejectsJsonBreakingChars() public {
        address owner = claw.owner();
        string[5] memory bad = [
            'https://example.test/"x/',
            "https://example.test/\\x/",
            "https://example.test/\nx/",
            "https://example.test/\tx/",
            string(abi.encodePacked("https://example.test/", bytes1(0x00)))
        ];
        for (uint256 i; i < bad.length; ++i) {
            vm.prank(owner);
            vm.expectRevert(abi.encodeWithSelector(PenguinClaw.InvalidImageBaseURI.selector, 21));
            claw.setImageBaseURI(bad[i]);
        }
        assertEq(claw.imageBaseURI(), "");

        // 인코딩한 따옴표(%22)·한글 등 그 밖의 문자는 그대로 허용
        vm.prank(owner);
        claw.setImageBaseURI(unicode"https://example.test/펭귄%22/");
        assertEq(claw.imageBaseURI(), unicode"https://example.test/펭귄%22/");
    }

    /// 아무 바이트 하나를 넣어 봐도: 거절되는 건 정확히 ", \, 0x00-0x1F
    function testFuzz_setImageBaseURI_rejectsExactlyJsonBreakingBytes(uint8 c) public {
        bytes memory uri = abi.encodePacked("https://a.test/", bytes1(c));
        bool breaks = c < 0x20 || c == 0x22 || c == 0x5c;
        vm.prank(claw.owner());
        if (breaks) vm.expectRevert(abi.encodeWithSelector(PenguinClaw.InvalidImageBaseURI.selector, 15));
        claw.setImageBaseURI(string(uri));
    }

    // ── 멈춘 판 정리 ──────────────────────────────────────────

    function test_clearStuckPlay_onlyAfterWait_andLateCallbackIgnored() public {
        uint256 id = _play(alice);
        address owner = claw.owner();

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(PenguinClaw.NotStuckYet.selector, uint64(block.timestamp)));
        claw.clearStuckPlay(alice);

        vm.warp(block.timestamp + 1 hours);
        vm.expectEmit(address(claw));
        emit PlayCleared(alice, id);
        vm.prank(owner);
        claw.clearStuckPlay(alice);
        assertEq(claw.inFlightRequest(alice), 0);

        // 늦게 온 콜백: revert 없이 무시, 판정·민팅·천장 변화 없음
        assertTrue(_fulfill(id, CATCH, LEGEND, 1));
        assertEq(claw.balanceOf(alice), 0);
        (uint16 pity, uint32 plays,,,) = claw.playerInfo(alice);
        assertEq(pity, 0);
        assertEq(plays, 0);

        vm.prank(owner);
        vm.expectRevert(PenguinClaw.NoPlayInFlight.selector);
        claw.clearStuckPlay(alice);
        _play(alice);
    }
}
