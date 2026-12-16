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

## 2. 실제 플레이 검증 (새 컨트랙트 첫 판)

새 컨트랙트 `0xEBaf…47eA`의 첫 요청(2026-12-14)은 구독 잔액 부족으로 만료됐고, 2026-12-16 두 번째 요청이 처음으로 끝까지 처리됐습니다 (2-4 기록). 설정을 바꾸거나 다시 배포하면 아래 순서대로 한 판을 돌리고 값을 표에 적습니다.

RPC에 따라 `cast logs`의 블록 범위가 제한됩니다 (예: publicnode는 50000블록). 그래서 아래 명령은 플레이한 블록부터 찾습니다.

### 2-1. 플레이 전 확인 (읽기만)

```bash
cast call $COORD "getSubscription(uint256)(uint96,uint96,uint64,address,address[])" $SUB --rpc-url $SEPOLIA_RPC_URL
cast call $COORD "pendingRequestExists(uint256)(bool)" $SUB --rpc-url $SEPOLIA_RPC_URL
cast call $CLAW "globalPlayInfo()(uint32,uint32)" --rpc-url $SEPOLIA_RPC_URL
cast call $CLAW "callbackGasLimit()(uint32)" --rpc-url $SEPOLIA_RPC_URL
```

| 확인 | 기대값 | 2026-12-16 실제 |
| --- | --- | --- |
| 구독 LINK 잔액 (1번째 값, juels) | **최소 잔액 이상** (아래 계산, 지금 약 120 LINK). 150 LINK 이상 권장 | 149999796653361265895 (약 150 LINK) |
| 구독 주인 (4번째 값) | deployer 또는 옮긴 뒤 ops | 0x7870…55B7 |
| 컨슈머 (5번째 값) | `[$CLAW]` 하나. 옛 주소 `$OLD`가 없어야 함 | [0xEBaf…47eA] |
| 대기 중 요청 | false. 단, 지금 구독은 만료된 첫 요청이 남아 **계속 true** | true |
| 전체 한도 (오늘 판 수, 한도) | 한도가 0이 아님 | 1, 100 |
| 콜백 가스 한도 | 800000 | 800000 |

**최소 잔액 계산.** 한 판에 실제로 빠지는 LINK는 약 0.0002개지만, Chainlink 노드는 가스 레인 상한으로 계산한 금액이 구독에 있어야 요청을 처리합니다 ([Chainlink 문서](https://docs.chain.link/vrf/v2-5/overview/subscription)의 최소 잔액 공식).

```
500 gwei × (검증 가스 200,000 + 콜백 가스 한도 800,000) × 1.2(LINK 프리미엄 20%) ÷ LINK 가격(ETH)
= 0.6 ETH ÷ 0.00501 ≈ 120 LINK
```

LINK 가격은 코디네이터가 쓰는 피드에서 읽습니다 (2번째 값, 소수 18자리).

```bash
FEED=$(cast call $COORD "LINK_NATIVE_FEED()(address)" --rpc-url $SEPOLIA_RPC_URL)
cast call $FEED "latestRoundData()(uint80,int256,uint256,uint256,uint80)" --rpc-url $SEPOLIA_RPC_URL
```

- LINK 가격이 ETH 대비 떨어지면 필요한 개수가 늘어납니다. 125 LINK는 약 4%, 150 LINK는 약 20% 하락까지 버팁니다.
- 콜백 가스 한도를 올려도 늘어납니다 (1,000,000이면 약 144 LINK).
- 가스 레인(keyHash)과 결제 방식(nativePayment)은 `immutable`이라 다시 배포해야 바뀝니다. Ethereum Sepolia에는 500 gwei 레인 하나뿐입니다.
- 테스트 LINK는 [faucets.chain.link/sepolia](https://faucets.chain.link/sepolia)에서 **Ethereum Sepolia** LINK로 받습니다.

### 2-2. 한 판 돌리기

사이트에서 MetaMask(플레이 지갑)로 내리기를 한 번 누릅니다. 진행 기록에 "플레이 트랜잭션 ↗" 링크가 생기면 그 해시를 적어 둡니다.

```bash
ME=<플레이한 지갑 주소>
TX=<play 트랜잭션 해시>
B=$(cast receipt $TX blockNumber --rpc-url $SEPOLIA_RPC_URL)
```

### 2-3. 한 판 뒤 확인

**① 요청 (`PlayRequested`)**: play 트랜잭션에서 requestId를 꺼냅니다.

```bash
cast logs --address $CLAW --from-block $B --to-block $B "PlayRequested(address indexed player,uint256 indexed requestId)" $ME --rpc-url $SEPOLIA_RPC_URL
REQ=$(cast to-dec <위 출력 topics의 3번째 값>)
```

**② 코디네이터 콜백 (`RandomWordsFulfilled`)**: 보통 1분 안에 옵니다 (확인 3블록 + 노드 처리).

```bash
cast logs --address $COORD --from-block $B "RandomWordsFulfilled(uint256 indexed requestId,uint256 outputSeed,uint256 indexed subId,uint96 payment,bool nativePayment,bool success,bool onlyPremium)" $REQ --rpc-url $SEPOLIA_RPC_URL
FTX=<위 출력의 transactionHash>
cast abi-decode --input "f(uint256,uint96,bool,bool,bool)" <위 출력의 data>
#   순서: outputSeed, payment(이번 판 LINK, juels), nativePayment, success, onlyPremium
cast from-wei <payment>        # LINK 단위로
```

- `success`가 **true**여야 콜백(판정·민팅)이 끝까지 돈 것입니다. false면 2-5의 ③으로 갑니다.

**③ 결과 (`PlayResolved`, 당첨 시 `Transfer`)**

```bash
cast logs --address $CLAW --from-block $B "PlayResolved(address indexed player,uint256 indexed requestId,bool win,uint8 grade,uint64 dna,uint256 tokenId,bool pity)" $ME $REQ --rpc-url $SEPOLIA_RPC_URL
cast abi-decode --input "f(bool,uint8,uint64,uint256,bool)" <위 출력의 data>
#   순서: win, grade(0 일반, 1 레어, 2 전설), dna, tokenId(실패면 0), pity(천장 발동)
cast receipt $FTX --rpc-url $SEPOLIA_RPC_URL | grep -c Transfer   # 당첨이면 Transfer 로그가 있다
```

**④ 가스**

```bash
cast receipt $FTX gasUsed --rpc-url $SEPOLIA_RPC_URL
```

- 이 값은 **콜백 트랜잭션 전체**입니다. 코디네이터의 난수 증명 검증이 들어 있어서 콜백 가스 한도(800000)와 바로 비교하는 값이 아닙니다.
- 한도와 비교할 값은 **컨트랙트 콜백 함수 자체의 가스**입니다. Etherscan에서 `$FTX` 페이지를 열고 트랜잭션 트레이스 보기(메뉴 이름은 Etherscan 화면에 따라 다름, 미확인)에서 `$CLAW`의 `rawFulfillRandomWords` 호출 gasUsed를 봅니다. 디버그 트레이스를 지원하는 RPC면 `cast run $FTX --rpc-url $SEPOLIA_RPC_URL`로도 봅니다 (publicnode는 지원하지 않음, 2026-12-14 확인).
- 로컬 측정(Sepolia 가스 규칙, `--hardfork amsterdam`)에서 최악의 경우(첫 당첨 민팅)는 약 50.6만이었습니다. 실제 값이 70만을 넘으면 한도를 올립니다.

**⑤ LINK 소모**: 2-1의 구독 잔액과 지금 잔액의 차이가 ②의 payment와 같아야 합니다.

### 2-4. 기록

| 날짜 | requestId | 결과 | 콜백 트랜잭션 gasUsed | 콜백 함수 가스 | LINK 소모 | 비고 |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-14 | `61388328273617313117504051299215269459352491481318147344761073566264038722433` | 없음 (만료) | - | - | 0 | 잔액 20 LINK로 부족. 24시간 안에 최소 잔액을 못 채움. 만료 뒤 125 LINK로 채워도 콜백이 오지 않아 2026-12-16 `clearStuckPlay`로 무효 처리 |
| 2026-12-16 | `6450710003643467113585200122745288752514964659507486144582469088553519214764` | 일반 (펭귄 #1) | 596,123 | 미확인 (트레이스 필요) | 0.000203346638734105 | 처음 끝까지 처리된 판. 잔액 125 LINK. 블록 12349197 → 12349202, 60초 |

결과 칸: 실패 / 일반 / 레어 / 전설 (천장이면 "천장" 표시).

### 2-5. 실패했을 때 확인 순서

1. **컨슈머 미등록**: play 트랜잭션 자체가 revert합니다 (코디네이터 `InvalidConsumer`). 2-1의 컨슈머 목록에 `$CLAW`가 있는지 봅니다. 없으면 구독 주인 지갑으로 등록합니다.
   ```bash
   cast send $COORD "addConsumer(uint256,address)" $SUB $CLAW --account <구독 주인> --rpc-url $SEPOLIA_RPC_URL
   ```
2. **잔액 부족**: play는 성공했는데 콜백이 오지 않고, Subscription Manager(vrf.chain.link)에 요청이 대기(pending)로 남습니다. 잔액이 0이 아니어도 **최소 잔액(2-1)보다 적으면** 이렇게 됩니다.
   - 먼저 `setGlobalDailyLimit(0)`으로 막아 다른 사람의 판까지 멈추지 않게 합니다.
   - **24시간 안에** 최소 잔액 이상으로 충전하면 기다리던 요청이 처리됩니다 (Chainlink 문서). 그 뒤에는 만료되어 충전해도 처리되지 않으므로 `clearStuckPlay`로 무효 처리합니다.
   - 다시 열 때는 한도를 1로 두고 한 판을 확인한 뒤 100으로 되돌립니다.
   - 만료된 요청은 코디네이터에 대기 중으로 남습니다. 그 구독은 해지(`cancelSubscription`)와 컨슈머 제거(`removeConsumer`)가 `PendingRequestExists`로 막힙니다. 플레이와 구독 주인 이전은 됩니다.
3. **콜백 가스 부족**: `RandomWordsFulfilled.success = false`. 판정과 민팅이 되돌려져 그 주소의 판이 멈춥니다 (`playerInfo`의 마지막 값 pendingRequest가 0이 아님). 운영자가 한도를 올리고(최소 잔액도 함께 늘어나니 2-1을 다시 계산), 요청 1시간 뒤 멈춘 판을 무효 처리합니다. 무효 처리한 판의 천장·판 수는 그대로이고 오늘 쓴 1판은 돌아오지 않습니다.
   ```bash
   cast send $CLAW "setCallbackGasLimit(uint32)" 1000000 --account <운영자> --rpc-url $SEPOLIA_RPC_URL
   cast call $CLAW "playerInfo(address)(uint16,uint32,uint16,uint16,uint256)" $ME --rpc-url $SEPOLIA_RPC_URL
   cast send $CLAW "clearStuckPlay(address)" $ME --account <운영자> --rpc-url $SEPOLIA_RPC_URL   # 요청 1시간 뒤
   ```
4. **콜백이 아예 안 옴** (잔액도 충분): 확인 블록 수(3)만큼 기다렸는지, Chainlink 상태 페이지에 Sepolia VRF 장애가 있는지 봅니다. 사이트는 일정 시간이 지나면 "결과 확인"으로 넘어갑니다.
