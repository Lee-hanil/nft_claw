// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IVRFCoordinatorV2Plus} from "@chainlink/contracts/src/v0.8/vrf/dev/interfaces/IVRFCoordinatorV2Plus.sol";
import {
    IVRFMigratableConsumerV2Plus
} from "@chainlink/contracts/src/v0.8/vrf/dev/interfaces/IVRFMigratableConsumerV2Plus.sol";
import {ConfirmedOwner} from "@chainlink/contracts/src/v0.8/shared/access/ConfirmedOwner.sol";

/// @title VRF v2.5 컨슈머 부모 (코디네이터 변경은 코디네이터만)
/// @notice Chainlink VRFConsumerBaseV2Plus(chainlink-brownie-contracts 1.3.0)와 같고, setCoordinator 권한 하나만 다르다.
///         원본은 owner도 setCoordinator를 부를 수 있어서, 운영자가 코디네이터를 자기 주소로 바꾸고
///         rawFulfillRandomWords로 원하는 난수를 넣을 수 있다 (docs/review-2026-12.md 2-5).
///         원본 함수가 virtual이 아니라 override할 수 없으므로 부모를 바꾼다.
/// @dev 코디네이터 이전은 VRFCoordinatorV2_5.migrate()가 구독의 컨슈머마다 setCoordinator를 직접 부르는 방식이라
///      그대로 동작한다 (구독 주인이 호출, 대상은 Chainlink가 등록한 코디네이터만, 대기 중인 요청이 없어야 함).
abstract contract VRFConsumerCoordinatorOnly is IVRFMigratableConsumerV2Plus, ConfirmedOwner {
    error OnlyCoordinatorCanFulfill(address have, address want);
    /// owner를 포함해 현재 코디네이터가 아닌 주소가 setCoordinator를 부름
    error OnlyCoordinatorCanMigrate(address have, address coordinator);
    error ZeroAddress();

    /// 요청은 항상 이 주소로 보낸다 (이전되면 코디네이터가 바꿔 준다)
    IVRFCoordinatorV2Plus public s_vrfCoordinator;

    constructor(address _vrfCoordinator) ConfirmedOwner(msg.sender) {
        if (_vrfCoordinator == address(0)) revert ZeroAddress();
        s_vrfCoordinator = IVRFCoordinatorV2Plus(_vrfCoordinator);
    }

    /// @dev 증명을 검증한 코디네이터가 rawFulfillRandomWords를 통해 부른다
    // forge-lint: disable-next-line(mixed-case-function) Chainlink 원본과 같은 이름
    function fulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) internal virtual;

    /// @notice 원본과 같음: 현재 코디네이터만 난수를 넣을 수 있다
    function rawFulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) external {
        if (msg.sender != address(s_vrfCoordinator)) {
            revert OnlyCoordinatorCanFulfill(msg.sender, address(s_vrfCoordinator));
        }
        fulfillRandomWords(requestId, randomWords);
    }

    /// @inheritdoc IVRFMigratableConsumerV2Plus
    /// @dev 원본과 다른 점: owner는 부를 수 없다. 현재 코디네이터(이전할 때의 migrate)만
    function setCoordinator(address _vrfCoordinator) external override {
        if (msg.sender != address(s_vrfCoordinator)) {
            revert OnlyCoordinatorCanMigrate(msg.sender, address(s_vrfCoordinator));
        }
        if (_vrfCoordinator == address(0)) revert ZeroAddress();
        // forge-lint: disable-next-line(missing-events-access-control) 바로 다음 줄의 CoordinatorSet(인터페이스 이벤트)을 못 알아봄
        s_vrfCoordinator = IVRFCoordinatorV2Plus(_vrfCoordinator);
        emit CoordinatorSet(_vrfCoordinator);
    }
}
