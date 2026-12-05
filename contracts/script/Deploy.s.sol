// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script, console2} from "forge-std/Script.sol";
import {IVRFCoordinatorV2Plus} from "@chainlink/contracts/src/v0.8/vrf/dev/interfaces/IVRFCoordinatorV2Plus.sol";
import {PenguinClaw} from "../src/PenguinClaw.sol";

/// VRFCoordinatorV2_5의 설정 (Sepolia에서 cast call로 확인한 필드 순서)
interface ICoordinatorConfig {
    function s_config()
        external
        view
        returns (
            uint16 minimumRequestConfirmations,
            uint32 maxGasLimit,
            bool reentrancyLock,
            uint32 stalenessSeconds,
            uint32 gasAfterPaymentCalculation,
            uint32 fulfillmentFlatFeeNativePPM,
            uint32 fulfillmentFlatFeeLinkDiscountPPM,
            uint8 nativePremiumPercentage,
            uint8 linkPremiumPercentage
        );
}

/// Sepolia 배포.
///   시뮬레이션: forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL
///   실제 배포:  위 명령에 --broadcast --account <keystore 이름> (+ --verify)
/// 환경변수: VRF_SUBSCRIPTION_ID (필수), 나머지는 기본값 있음
contract Deploy is Script {
    uint256 constant SEPOLIA = 11_155_111;
    address constant SEPOLIA_COORDINATOR = 0x9DdfaCa8183c41ad55329BdeeD9F6A8d53168B1B;
    /// Sepolia 500 gwei key hash
    bytes32 constant SEPOLIA_KEY_HASH = 0x787d74caea10b2b357790d5b5247c2f63d1d91572a9846f780606e4d953677ae;

    function run() external returns (PenguinClaw claw) {
        require(block.chainid == SEPOLIA || vm.envOr("ALLOW_OTHER_CHAIN", false), "Sepolia only");

        address coordinator = vm.envOr("VRF_COORDINATOR", SEPOLIA_COORDINATOR);
        bytes32 keyHash = vm.envOr("VRF_KEY_HASH", SEPOLIA_KEY_HASH);
        uint256 subId = vm.envUint("VRF_SUBSCRIPTION_ID");
        uint32 callbackGas = uint32(vm.envOr("CALLBACK_GAS_LIMIT", uint256(300_000)));
        bool nativePayment = vm.envOr("VRF_NATIVE_PAYMENT", false);
        uint16 dailyLimit = uint16(vm.envOr("DAILY_LIMIT", uint256(50)));
        // 모든 주소 합산 하루 한도 (지갑을 늘려 구독 LINK를 소진시키는 것 방지). 배포 후 setGlobalDailyLimit로 조정
        uint32 globalDailyLimit = uint32(vm.envOr("GLOBAL_DAILY_LIMIT", uint256(1000)));
        // 예: https://<도메인>/api/penguin/  (끝의 / 포함, 비우면 이미지 없이 배포)
        string memory imageBaseURI = vm.envOr("IMAGE_BASE_URI", string(""));

        // 확인 블록 수는 코디네이터가 허용하는 최솟값
        (uint16 minConfirmations, uint32 maxGas,,,,,,,) = ICoordinatorConfig(coordinator).s_config();
        require(callbackGas <= maxGas, "callback gas > coordinator max");

        console2.log("coordinator          ", coordinator);
        console2.log("subscription         ", subId);
        console2.log("requestConfirmations ", minConfirmations);
        console2.log("callbackGasLimit     ", callbackGas);
        console2.log("nativePayment        ", nativePayment);
        console2.log("dailyLimit           ", dailyLimit);
        console2.log("globalDailyLimit     ", globalDailyLimit);
        console2.log("imageBaseURI         ", imageBaseURI);

        vm.startBroadcast();
        claw = new PenguinClaw(
            coordinator, keyHash, subId, minConfirmations, callbackGas, nativePayment, dailyLimit, globalDailyLimit
        );
        if (bytes(imageBaseURI).length > 0) claw.setImageBaseURI(imageBaseURI);
        _addConsumer(coordinator, subId, address(claw));
        vm.stopBroadcast();

        console2.log("PenguinClaw          ", address(claw));
    }

    /// 배포자가 구독 주인이면 컨슈머로 바로 등록, 아니면 안내만
    function _addConsumer(address coordinator, uint256 subId, address claw) internal {
        try IVRFCoordinatorV2Plus(coordinator).getSubscription(subId) returns (
            uint96 balance, uint96 nativeBalance, uint64, address owner, address[] memory
        ) {
            console2.log("sub LINK balance     ", balance);
            console2.log("sub native balance   ", nativeBalance);
            if (owner == msg.sender) {
                IVRFCoordinatorV2Plus(coordinator).addConsumer(subId, claw);
                console2.log("consumer added");
            } else {
                console2.log("!! subscription owner is", owner, "- add consumer at vrf.chain.link");
            }
        } catch {
            console2.log("!! subscription not found - create one at vrf.chain.link and add the consumer");
        }
    }
}
