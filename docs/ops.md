# 운영 가이드

Pengrab 컨트랙트와 VRF 구독을 운영하는 방법입니다. 이 문서의 `cast send`는 모두 운영자가 직접 터미널에서 실행합니다. 개인키와 `.env` 내용은 어디에도 붙여넣지 않습니다.

## 공통 값

```bash
cd contracts
set -a; source .env; set +a          # SEPOLIA_RPC_URL 등을 불러온다 (내용은 출력하지 않는다)
CLAW=0xEBaf17BF92f678129ad1DDE2e9FfeDf50e6047eA   # PenguinClaw (Pengrab), 배포 블록 12334188
COORD=0x9DdfaCa8183c41ad55329BdeeD9F6A8d53168B1B  # VRF v2.5 코디네이터 (Sepolia)
SUB=70751844274369939431424554097507552324291577349655172329481397506160070457410
OLD=0x06612C1F85BE1c2DABE65722f89eeFEAb69a6469    # 사용 중지한 옛 컨트랙트
```

## 1. 운영 지갑 분리

지금은 배포 지갑(`deployer`, 0x7870…55B7)이 컨트랙트 주인이자 VRF 구독 주인이고, 평소 플레이하는 지갑과도 같습니다. 브라우저에서 매일 서명하는 지갑이 털리면 운영 권한도 함께 넘어가므로, 운영 전용 지갑을 따로 둡니다.

| 권한 | 지금 주인 | 할 수 있는 일 |
| --- | --- | --- |
| 컨트랙트 주인 (`owner()`) | deployer | 하루 한도·전체 한도, 구독 번호, 콜백 가스 한도, 이미지 주소 변경, 1시간 넘게 멈춘 판 무효 처리. 확률·천장·코디네이터는 못 바꿈 |
| VRF 구독 주인 | deployer | 컨슈머 추가·제거, 구독 취소와 남은 LINK 인출 ([Chainlink 문서](https://docs.chain.link/vrf/v2-5/overview/subscription): "only the owner can add approved consuming contracts or withdraw funds") |

둘 다 옮기는 것을 권합니다. 구독 주인만 남겨 두면 플레이 지갑이 털렸을 때 구독을 취소하거나 컨슈머를 빼서 서비스를 멈출 수 있습니다.

### 1-1. 운영 지갑 만들기

```bash
cast wallet new ~/.foundry/keystores ops     # 암호를 묻고, 암호화된 키스토어로 바로 저장 (개인키는 화면에 안 나옴)
cast wallet address --account ops            # 새 주소 확인 (암호 입력)
OPS=<위에서 나온 주소>
```

- 운영 지갑은 MetaMask 같은 브라우저 지갑에 넣지 않습니다. 터미널(`--account ops`)에서만 씁니다.
- 이미 따로 만든 지갑이 있으면 `cast wallet import ops --interactive`로 키스토어에 가져옵니다 (개인키를 숨김 입력).
- 받는 쪽 트랜잭션(수락) 가스용으로 Sepolia ETH를 조금 보냅니다. 0.005 ETH면 충분합니다.

```bash
cast send $OPS --value 0.005ether --account deployer --rpc-url $SEPOLIA_RPC_URL
```

### 1-2. 컨트랙트 주인 옮기기 (2단계)

PenguinClaw는 Chainlink `ConfirmedOwner`를 씁니다. 지금 주인이 `transferOwnership`으로 제안하고, 새 주인이 `acceptOwnership`으로 받아야 넘어갑니다 (`lib/.../shared/access/ConfirmedOwnerWithProposal.sol`). 받기 전까지는 지금 주인이 그대로입니다. 주소를 잘못 넣었으면 다시 `transferOwnership`을 보내면 제안이 바뀝니다.

```bash
cast send $CLAW "transferOwnership(address)" $OPS --account deployer --rpc-url $SEPOLIA_RPC_URL
cast send $CLAW "acceptOwnership()" --account ops --rpc-url $SEPOLIA_RPC_URL
```

### 1-3. VRF 구독 주인 옮기기 (2단계)

VRF v2.5 코디네이터의 `requestSubscriptionOwnerTransfer` → `acceptSubscriptionOwnerTransfer` 순서입니다 (`lib/.../vrf/dev/SubscriptionAPI.sol` 371~395줄). 대기 중인 요청이 있어도 옮길 수 있습니다. Chainlink 문서에는 구독 소유권을 옮길 수 있다는 언급만 있고, 함수 이름과 Subscription Manager 화면 절차는 나오지 않습니다 (2026-12-14 확인).

```bash
cast send $COORD "requestSubscriptionOwnerTransfer(uint256,address)" $SUB $OPS --account deployer --rpc-url $SEPOLIA_RPC_URL
cast send $COORD "acceptSubscriptionOwnerTransfer(uint256)" $SUB --account ops --rpc-url $SEPOLIA_RPC_URL
```

### 1-4. 옮긴 뒤 확인

```bash
cast call $CLAW "owner()(address)" --rpc-url $SEPOLIA_RPC_URL                       # $OPS
cast call $COORD "getSubscription(uint256)(uint96,uint96,uint64,address,address[])" $SUB --rpc-url $SEPOLIA_RPC_URL
#   4번째 값(구독 주인)이 $OPS, 5번째 값(컨슈머)이 [$CLAW] 하나

cast logs --address $CLAW --from-block 12334188 "OwnershipTransferred(address indexed from,address indexed to)" --rpc-url $SEPOLIA_RPC_URL
cast logs --address $COORD --from-block 12334188 "SubscriptionOwnerTransferred(uint256 indexed subId,address from,address to)" $SUB --rpc-url $SEPOLIA_RPC_URL
```

- 컨트랙트 쪽: `OwnershipTransferRequested` 다음 `OwnershipTransferred(deployer, ops)`가 한 번씩 있어야 합니다.
- 구독 쪽: `SubscriptionOwnerTransferRequested` 다음 `SubscriptionOwnerTransferred`가 있어야 합니다. data에 이전 주인과 새 주인이 들어 있습니다.

### 1-5. 옮긴 뒤 달라지는 것

- 운영 명령(`setGlobalDailyLimit`, `clearStuckPlay` 등)은 `--account ops`로 보냅니다. deployer로 보내면 `Only callable by owner`로 실패합니다.
- 배포 스크립트(`script/Deploy.s.sol`)는 보내는 지갑이 구독 주인일 때만 컨슈머를 직접 등록합니다. 다시 배포할 일이 생기면 `--account ops --sender $OPS`로 배포합니다.
- deployer 지갑은 이제 일반 플레이 지갑입니다.
