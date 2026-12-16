# Pengrab (펭그랩)

조작할 수 없는 펭귄 뽑기 · A provably fair penguin claw machine

오락실 인형뽑기 웹 게임. 집게로 펭귄 인형을 건지면, 16자리 DNA로 생김새가 정해진 NFT 카드가 됩니다.
두 가지 모드로 돕니다.

| 모드 | 언제 | 판정 | 저장 |
| --- | --- | --- | --- |
| 로컬 | `NEXT_PUBLIC_CLAW_ADDRESS`가 없을 때, 또는 `?local=1`·`?debug=1`(개발 빌드만) | 브라우저 | localStorage |
| 체인 | 컨트랙트 주소가 있을 때 | PenguinClaw 컨트랙트의 Chainlink VRF v2.5 콜백 | 지갑의 NFT (소울바운드) |

로컬 모드는 연습용이라 화면 맨 위에 "연습 모드 · NFT가 아니에요" 띠가 붙고, 카드는 두꺼운 검정 테두리와 "연습" 도장으로 실제 NFT 카드와 구분됩니다.

## 배포

| 항목 | 값 |
| --- | --- |
| 사이트 | https://penguin-claw.vercel.app |
| 네트워크 | Sepolia 테스트넷 |
| 컨트랙트 | [`0xEBaf17BF92f678129ad1DDE2e9FfeDf50e6047eA`](https://sepolia.etherscan.io/address/0xEBaf17BF92f678129ad1DDE2e9FfeDf50e6047eA#code) (Pengrab / PGRAB, 배포 블록 12334188) |
| 소스 검증 | [Etherscan](https://sepolia.etherscan.io/address/0xEBaf17BF92f678129ad1DDE2e9FfeDf50e6047eA#code) · [Sourcify](https://repo.sourcify.dev/11155111/0xEBaf17BF92f678129ad1DDE2e9FfeDf50e6047eA) (exact match) |
| 옛 컨트랙트 | `0x06612C1F85BE1c2DABE65722f89eeFEAb69a6469` (이름 "NFT 인형뽑기 펭귄", 심볼 CLAWPENG). **사용 중지** (2026-12-14): 전체 한도 0, VRF 구독에서 뺌. 재배포 이유는 이름 변경(Pengrab / PGRAB)이고, 판정 코드는 같습니다 |

> 옛 컨트랙트에서 뽑은 펭귄은 Etherscan에만 남고 사이트에는 나오지 않습니다. 운영 절차와 첫 판 검증은 [docs/ops.md](docs/ops.md), 남은 할 일은 [TODO.md](TODO.md)

체인 범위: **Sepolia 테스트넷, 무료 뽑기(주소당 하루 50판, 모두 합쳐 하루 100판, 매일 오전 9시(한국시간) 초기화), 거래 기능 없음** → [온체인 구조](#온체인-구조-sepolia--chainlink-vrf-v25)

## 실행

```bash
npm install
npm run dev          # http://localhost:3000
```

- 개발자 모드: http://localhost:3000/?debug=1 (항상 로컬 모드, 진행 단계·실패 화면 확인용). `npm run dev`에서만 켜지고, `next build`로 만든 배포본에서는 무시됩니다
- 체인 모드: `.env.example`을 `.env.local`로 복사해 컨트랙트 주소를 넣습니다
- 로컬 체인으로 체인 모드 해 보기: `npm run chain:local` → 출력된 값을 `.env.local`에 넣고 `npm run dev`
  (anvil + VRF Mock + PenguinClaw를 띄우고, 실제 VRF 노드처럼 3블록 뒤 난수를 보내는 응답기까지 실행)
- 프로덕션 빌드: `npm run build && npm start`
- 테스트: `npm test` (특성 표 규칙, 유전자 전수 검사, 확률·천장·DNA 몬테카를로, 저장·서비스, 생성 파일 최신 여부,
  Foundry가 있으면 anvil 위의 실제 컨트랙트로 ChainGachaService 통합 테스트까지)
- 컨트랙트 테스트: `npm run test:contracts` ([Foundry](https://getfoundry.sh) 필요, `git submodule update --init --recursive` 먼저)
- 특성 표(`traits.ts`)를 고치면: `npm run gen:contracts` → Solidity 상수 라이브러리와 테스트 벡터를 다시 만듭니다
- 컨트랙트를 고치면: `npm run gen:abi` → `src/lib/chain/abi.ts`를 다시 만듭니다

## 조작

| 동작 | 키보드 | 화면 |
| --- | --- | --- |
| 집게 좌우 이동 | ← → (누르고 있기) | ◀ ▶ 버튼 누르고 있기 |
| 집게 내리기 | Space | 내리기 버튼 |
| 카드 닫기 | Esc | 한 판 더 |

## 확률

| 항목 | 일반 모드 | 개발자 모드 (`?debug=1`) |
| --- | --- | --- |
| 집게 성공 | 30% | 90% |
| 일반 | 89.9% | 40% |
| 레어 | 10% | 40% |
| 전설 | 0.1% | 20% |
| 천장 | 200판 연속 레어 미만이면 200번째 판은 집게 성공 + 레어 이상 확정 (레어:전설 = 10:0.1 비율 유지) | 동일. "천장 직전으로" 버튼 제공 |

실패할 때는 세 가지 지점 중 하나에서 떨어집니다: 집는 순간 미끄러짐 / 들어 올리다 추락 / 출구로 옮기다 추락.
(떨어지는 지점은 연출일 뿐입니다. 판정은 성공·실패와 등급뿐입니다.)

### 개발자 모드 버튼

| 버튼 | 하는 일 |
| --- | --- |
| 천장 직전으로 | 천장 카운터를 199로 |
| 다음 뽑기 실패 | 다음 요청이 전달되지 않음 (판 수 그대로, 다시 내리면 됨) |
| 다음 결과 지연 | 요청은 들어갔는데 결과가 늦는 상황. 기계가 잠기고 [결과 확인]으로 받음 |
| 다음 확정 실패 | 당첨 후 소유권 확정 실패 → 유리창 위 [다시 시도] |
| 전부 초기화 | 기록 삭제 |

개발자 모드는 모든 응답이 0.7초 늦게 옵니다.

## 펭귄 DNA

- 당첨될 때마다 16자리 DNA 생성 → 2자리씩 8개 유전자(00~99)
- 유전자 순서: 몸 색 · 배 무늬 · 눈 · 부리 · 모자 · 목 장식 · 손 소품 · 배경 (부위마다 8~10종)
- 각 특성은 희귀도(흔함/보통/희귀/영웅/전설)와 등급별 가중치 `[일반, 레어, 전설]`를 가짐. 풀마다 합 100
- 유전자 값을 뽑기 등급의 풀에서 누적 가중치 구간에 넣어 특성 결정 → 같은 DNA도 등급에 따라 다르게 생김
- 전설 풀 전용: 황금 몸, 태양 문장, 별빛 눈, 황금 부리, 왕관(100%), 왕실 망토, 황금 홀, 황금 오라
- 이름도 DNA에서 결정 (예: "말랑한 눈송이")
- 그림은 `components/PenguinArt.tsx`가 SVG 파츠를 코드로 조합 (이미지 파일 없음)

## 구조

```
src/lib/dna/             ← DNA → 특성 (Solidity 이식 대상, 정수 연산만)
  traits.ts              특성 표 (부위·종류·희귀도·등급별 가중치) + 표 검사 함수
  decode.ts              decodeDna / decodeDnaIndexes / penguinName / geneAt
  generate.ts            generateDna (16자리)
src/lib/gacha/           ← 뽑기 로직 (화면과 분리, React 의존 없음)
  types.ts               타입 (PullOutcome, OwnedPenguin, GachaState)
  config.ts              확률 설정 (일반 / 개발자 모드)
  engine.ts              순수 판정 함수: resolvePull, applyOutcome, 천장  ← 컨트랙트 콜백과 같은 규칙
  reveal.ts              공개 대기(스포일러 방지)·소유권 확정 표시
  storage.ts             localStorage 저장/불러오기·검사(sanitizeState)·탭 동기화 (키 nft-claw:v2)
  errors.ts              GachaError (rejected / network / timeout / limit / unknown)
  service.ts             GachaService 인터페이스 + LocalGachaService
  chainService.ts        ChainGachaService (play → 영수증 → 확인 블록 → PlayResolved, 이어 받기)
src/lib/chain/
  config.ts              체인 모드 설정 (환경변수), 탐색기 링크
  wallet.ts              지갑 어댑터: 브라우저 지갑(EIP-1193) / 개인키(테스트)
  abi.ts                 PenguinClaw ABI (생성 파일)
src/app/api/penguin/[tokenId]/route.ts   펭귄 SVG (imageBaseURI 연결용)
scripts/
  contract-tables.ts     traits.ts → Solidity 상수·테스트 벡터
  gen-abi.ts             Foundry 빌드 결과 → abi.ts
  local-chain.ts         anvil + Mock + 배포 + 로컬 VRF 응답기
  *.test.ts              vitest
src/components/
  Game.tsx               화면 조립, 서비스 호출, 확정·재시도·결과 확인 흐름
  ClawMachine.tsx        집게 기계 애니메이션·조작 (응답을 기다리는 동안 집게가 흔들림)
  ClaimStatus.tsx        소유권 확정 패널, 요청 실패·결과 지연 알림, 유리창 안내
  PlayProgress.tsx       진행 단계 (전송됨 → 블록 확인 → 난수 도착 → 공개) + 탐색기 링크
  ChainPanel.tsx         지갑·오늘 남은 판, 기계가 잠긴 이유(지갑·네트워크·한도)
  PrizeReveal.tsx        카드 뒤집기 + 등급별 연출, 상세 카드 보기
  NftCard.tsx            NFT 카드 (상세 / 썸네일 / 뒷면)
  PenguinArt.tsx         펭귄 SVG 파츠 조합
  Collection.tsx         내 펭귄 목록 + 특성 도감
  Panels.tsx             확률표, 천장 카운터
```

## 온체인 구조 (Sepolia + Chainlink VRF v2.5)

> 컨트랙트: `contracts/` (Foundry). 배포 주소는 [배포](#배포)

**보안 설계 요약.** 이 프로젝트의 약속은 "운영자도 결과를 고를 수 없다"입니다. 배포 전 리뷰(2026-12)에서 그 약속이 깨지는 경로를 찾았습니다. Chainlink `VRFConsumerBaseV2Plus`의 `setCoordinator`는 owner도 부를 수 있어서, 운영자가 코디네이터를 자기 주소로 바꾼 뒤 `rawFulfillRandomWords`로 원하는 난수(예: 전설)를 직접 넣을 수 있었습니다. 먼저 공격이 **성공하는** 재현 테스트(`test_ownerSwapsCoordinator_picksResult`)로 확인했고, `setCoordinator`를 코디네이터만 부를 수 있게 한 부모 `VRFConsumerCoordinatorOnly`로 바꾼 뒤 같은 테스트를 막히는 쪽(`test_ownerCannotSwapCoordinator_toPickResult`, `OnlyCoordinatorCanMigrate`)으로 뒤집었습니다 (커밋 `b2b61e2`, 2026-12-04). 이 차단은 첫 배포부터 들어가 있습니다. 2026-12-14 재배포는 이름 변경 때문이고 판정 코드는 같습니다. 다른 공격 경로는 [아래 표](#결과를-보고-되돌리는-공격이-안-통하는-이유)와 `contracts/test/Attacks.t.sol`에 있습니다.

### 결정 사항

| 항목 | 결정 |
| --- | --- |
| 네트워크·비용 | Sepolia, 무료 뽑기. VRF 비용은 운영자 구독(LINK) |
| 난수 | Chainlink VRF v2.5, 난수 3개 |
| 확인 블록 | 코디네이터가 허용하는 최솟값. Sepolia에서 `s_config()`로 읽은 값 **3** (배포 스크립트가 읽어서 넣음) |
| 토큰 | **소울바운드 (ERC-5192).** 전송·승인 불가, `locked()`는 항상 true, 민팅 때 `Locked` 이벤트. 주인은 소각 가능 |
| 하루 한도 | 주소당 하루(UTC) **50판**, 쿨다운 없음. 운영자가 `setDailyLimit`으로 변경, 0이면 새 플레이 중지 |
| 전체 한도 | 모든 주소를 합쳐 하루(UTC) **100판** (배포 때 `GLOBAL_DAILY_LIMIT`, 없으면 1000). 운영자가 `setGlobalDailyLimit`으로 변경, 0이면 전체 멈춤. 조회는 `globalPlayInfo()` |
| 콜백 가스 | 배포값 **800000**. 가장 비싼 경우(새 플레이어의 첫 당첨 민팅)를 `test_callbackGas_worstCase`로 재면 Foundry 기본 규칙에서 138,738, Sepolia 가스 규칙(`--hardfork amsterdam`)에서 **506,418** (2026-12-14). 컨트랙트 하한 `MIN_CALLBACK_GAS`(200k)는 Sepolia 최악값보다 낮으니 운영자가 50만 아래로 낮추면 안 됨 |
| 메타데이터 | `tokenURI`가 체인에서 JSON을 바로 만든다 (등급, DNA, 부위별 특성 이름). 이미지는 `imageBaseURI` + tokenId |
| 이미지 | 우선 Next.js `/api/penguin/{tokenId}`가 체인의 DNA·등급을 읽어 카드와 같은 SVG를 돌려준다. 온체인 SVG는 나중에 |

### 원칙

1. **판정은 전부 컨트랙트 안에서.** 집게 성공, 등급, DNA, 천장 모두 VRF 콜백이 정합니다.
   브라우저는 `play()`를 부르고 결과 이벤트를 받아 보여주기만 합니다.
   **등급이나 DNA를 인자로 받는 `mint`는 만들지 않습니다.** 그런 함수가 있으면 누구나 `mint(me, 아무 DNA, 전설)`을 부를 수 있습니다.
2. **요청과 판정은 다른 트랜잭션.** `play()` 시점에는 난수가 존재하지 않습니다.
3. **콜백에서 판정·천장·민팅을 한 번에.** "결과를 보고 가져갈지 고르는" 단계가 없습니다.

### 흐름

```
플레이어          PenguinClaw 컨트랙트                       VRF Coordinator (v2.5)
   │  play()  ─────▶ 요청 중인 판 있으면 revert
   │                 requestRandomWords(numWords=3) ───────▶ 요청 기록
   │                 inFlightRequest[player] = requestId
   │  ◀── PlayRequested(player, requestId)
   │
   │        (requestConfirmations 블록 이후, 코디네이터가 보내는 별도 트랜잭션)
   │                 fulfillRandomWords(requestId, words) ◀── 증명이 붙은 난수
   │                   words[0] → 집게 성공 (천장이면 무조건 성공)
   │                   words[1] → 등급 (천장이면 레어 이상에서만)
   │                   words[2] → DNA = words[2] % 10**16
   │                   천장 카운터·판 수 갱신, 성공이면 _mint(player, tokenId)
   │                   inFlightRequest[player] = 0
   │  ◀── PlayResolved(player, requestId, win, grade, dna, tokenId, pity)
```

판정 규칙은 `engine.ts`와 같습니다 (테스트로 고정된 그 규칙).
정수로만 계산합니다:

| 항목 | 컨트랙트 상수 | 계산 |
| --- | --- | --- |
| 집게 성공 30% | `CATCH_BPS = 3000` | `words[0] % 10_000 < 3000` |
| 등급 89.9 / 10 / 0.1% | `COMMON = 89_900`, `RARE = 10_000`, `LEGEND = 100` (합 100,000) | `x = words[1] % 100_000` → `x < 89_900` 일반, `< 99_900` 레어, 나머지 전설 |
| 천장 200판 | `PITY_LIMIT = 200` | `pityOf[player] + 1 >= 200`이면 성공 확정, `words[1] % 10_100 < 10_000` 레어 / 나머지 전설 |
| DNA | | `words[2] % 10**16` (특성은 저장하지 않고 `decode.ts`와 같은 `geneAt`/`pick`으로 보기 함수에서 계산) |

확률·천장은 `constant`라서 요청과 콜백 사이에 바뀔 수 없습니다.

### 컨트랙트 구성

```
contracts/
  src/PenguinClaw.sol               ERC-721 + ERC-5192 + ERC-4906 + VRF 컨슈머. play / 콜백 / 조회 / 운영자
  src/VRFConsumerCoordinatorOnly.sol  VRF 컨슈머 부모. Chainlink VRFConsumerBaseV2Plus와 같고 setCoordinator만 코디네이터 전용
  src/ClawRules.sol                 판정 규칙 (순수 함수, engine.ts와 같은 규칙)
  src/PenguinDna.sol                DNA → 특성 인덱스 (decode.ts와 같은 결과)
  src/generated/PenguinTraits.sol   특성 가중치·이름 (traits.ts에서 생성, 직접 고치지 않음)
  src/interfaces/IERC5192.sol
  test/                             퍼즈·통계·통합·공격 재현 테스트, JS와 해석 일치 테스트
  script/Deploy.s.sol               Sepolia 배포 (확인 블록 수를 코디네이터에서 읽음, 구독 주인이면 컨슈머 등록)
```

| 함수 | 누가 | 하는 일 |
| --- | --- | --- |
| `play()` | 누구나 | 하루 한도 확인 → VRF 요청 → `PlayRequested`. 기다리는 판이 있으면 `PlayInFlight` |
| `fulfillRandomWords` | 코디네이터 | 판정 → 천장·판 수 갱신 → 성공이면 `_mint` + `Locked` → `PlayResolved`. 절대 revert하지 않음 |
| `playerInfo(addr)` | 조회 | 천장, 총 판 수, 오늘 판 수, 하루 한도, 기다리는 요청 |
| `previewJudge(pity, words)` | 조회 | 난수 3개로 결과 다시 계산 (결과 검증용) |
| `dnaOf` / `gradeOf` / `traitsOf` / `tokenURI` / `locked` | 조회 | 토큰 정보 |
| `burn(tokenId)` | 토큰 주인 | 소각 |
| `setDailyLimit` / `setGlobalDailyLimit` / `setSubscriptionId` / `setCallbackGasLimit` / `setImageBaseURI` | 운영자 | 설정 (판정 규칙은 못 바꿈) |
| `clearStuckPlay(player)` | 운영자 | 1시간 넘게 콜백이 안 온 판을 무효 처리 |
| `setCoordinator(addr)` | **코디네이터만** (운영자 불가) | 코디네이터 이전. Chainlink `VRFCoordinatorV2_5.migrate()`가 구독의 컨슈머마다 직접 부른다. 운영자가 부르면 `OnlyCoordinatorCanMigrate` |
| `transferOwnership(addr)` → `acceptOwnership()` | 운영자 → 새 운영자 | 운영자 이전 (2단계). **운영 지갑은 플레이 지갑과 분리**: 컨트랙트 주인과 VRF 구독 주인을 브라우저에서 쓰지 않는 운영 전용 지갑으로 둔다. 절차는 [docs/ops.md](docs/ops.md) |

운영자 권한은 Chainlink `ConfirmedOwner`(2단계 소유권 이전)를 씁니다.

**코디네이터는 운영자가 바꿀 수 없습니다.** Chainlink `VRFConsumerBaseV2Plus`는 owner도 `setCoordinator`를 부를 수 있어서, 운영자가 코디네이터를 자기 주소로 바꾼 뒤 `rawFulfillRandomWords`로 원하는 난수(예: 전설)를 직접 넣을 수 있었습니다. 원본 함수가 `virtual`이 아니라서 같은 모양의 부모 `VRFConsumerCoordinatorOnly`를 두고 `setCoordinator`만 코디네이터 전용으로 바꿨습니다. 코디네이터 이전은 구독 주인이 `migrate(subId, 새 코디네이터)`를 부르면 코디네이터가 컨슈머의 `setCoordinator`를 부르는 방식이라 그대로 됩니다 (새 코디네이터는 Chainlink가 등록한 것만, 구독에 대기 중인 요청이 없어야 함. lib `VRFCoordinatorV2_5.sol`의 `migrate`). 이 절차는 공식 문서에는 없어서, 다음 VRF 버전이 재배포를 요구하면 재배포해야 합니다 (v2 → v2.5는 재배포였음).

### "결과를 보고 되돌리는" 공격이 안 통하는 이유

| 공격 | 이 구조에서 | 막는 장치 |
| --- | --- | --- |
| **같은 트랜잭션에서 결과 확인 후 revert.** 공격 컨트랙트가 `play()`를 부르고 결과가 나쁘면 되돌림 | `play()` 트랜잭션 안에는 결과가 없습니다. 난수는 몇 블록 뒤 코디네이터가 보내는 다른 트랜잭션에서 처음 생깁니다. 되돌릴 대상이 없습니다 | 요청·판정 분리 (VRF) |
| **결과 예측.** `prevrandao`·블록 해시·타임스탬프로 미리 계산 | 그런 값을 쓰지 않습니다. VRF 난수는 증명과 함께 오고, 노드가 값을 고를 수 없습니다 | VRF 증명 검증 (코디네이터) |
| **콜백 안에서 되돌리기.** 받는 쪽이 컨트랙트면 `_safeMint`가 부르는 `onERC721Received`에서 나쁜 결과일 때 revert. VRF는 실패한 콜백을 다시 부르지 않으므로, 결과를 버리고 새로 뽑는 셈 | 콜백에서 외부 호출을 하지 않습니다. **`_safeMint`가 아니라 `_mint`** 를 씁니다. 반복문 없음, 고정 가스 | 콜백은 절대 revert하지 않게 (Chainlink 권고) |
| **콜백 트랜잭션을 멤풀에서 보고 끼어들기.** 난수가 담긴 콜백 트랜잭션은 블록에 들어가기 전에 보입니다 | 요청 뒤에는 결과를 바꿀 행동이 없습니다. 취소·환불 함수가 없고, 판이 진행 중이면 `play()`도 revert합니다 (주소당 요청 하나) | 요청 후 입력 받지 않기 |
| **좋은 결과만 골라 가져가기** (2단계 claim 방식의 약점) | 콜백이 천장·판 수 갱신과 민팅을 한 번에 합니다. 가져가지 않을 선택지가 없습니다 | 콜백에서 상태 전부 반영 |
| **운영자가 중간에 확률 변경** | 확률·천장이 `constant` | 상수 |
| **운영자가 코디네이터를 자기 주소로 바꾸고 난수를 직접 넣기** | `setCoordinator`는 현재 코디네이터만 부를 수 있습니다. 운영자는 `OnlyCoordinatorCanMigrate`, 직접 넣기는 `OnlyCoordinatorCanFulfill` | `VRFConsumerCoordinatorOnly` |
| **체인 재편성(reorg)으로 요청을 다시 쓰기** | `requestConfirmations` 블록이 지난 뒤에 응답합니다 | 네트워크 최솟값(Sepolia 3) |
| **운영자가 멤풀의 콜백을 보고 판을 무효 처리** | `clearStuckPlay`는 요청 후 1시간이 지나야 쓸 수 있습니다. 정상 콜백은 몇 분 안에 옵니다 | 대기 시간 |

각 공격은 `contracts/test/Attacks.t.sol`에서 재현해 막히는 것을 확인합니다 (같은 트랜잭션에서 엿보기, 받기 거부로 콜백 실패시키기, 코디네이터 사칭, 기다리는 중 다시 요청, 운영자의 코디네이터 바꿔치기).

`prevrandao`를 쓰지 않는 이유는 `src/lib/dna/generate.ts` 주석에도 남겨 두었습니다.

### Sepolia 실측값

새 컨트랙트(`0xEBaf…47eA`)에서 처음 끝까지 처리된 판(2026-12-16, 일반 등급 당첨, 펭귄 #1, [콜백 트랜잭션](https://sepolia.etherscan.io/tx/0x58d8bbea5c193475626884b04f725f071e272948a239f7eae79467fffa2ddfe2))에서 쟀습니다. 재는 방법과 기록 표는 [docs/ops.md 2절](docs/ops.md#2-실제-플레이-검증-새-컨트랙트-첫-판).

| 항목 | 값 |
| --- | --- |
| 콜백 함수 가스 (`rawFulfillRandomWords`, 한도 800000과 비교) | 미확인 (트레이스 필요). 콜백은 성공(`success = true`) |
| 콜백 트랜잭션 gasUsed (코디네이터 증명 검증 포함) | 596,123 |
| 1판 LINK 비용 (`RandomWordsFulfilled.payment`) | 0.000203 LINK |
| 요청부터 콜백까지 걸린 시간 | 60초 (5블록) |

**구독에는 1판 비용보다 훨씬 많은 LINK가 있어야 합니다.** Chainlink는 실제 비용이 아니라 가스 레인 상한(500 gwei)으로 계산한 최소 잔액을 요구합니다. 지금 설정으로 **약 120 LINK**이고, LINK 가격에 따라 바뀌므로 **150 LINK 이상**을 권장합니다. 모자라면 `play()`는 성공해도 콜백이 오지 않아 판이 멈추고, 24시간이 지나면 요청이 만료됩니다. 실제로 2026-12-14 첫 요청은 잔액 20 LINK에서 멈춰 무효 처리했습니다. 계산식과 대응은 [docs/ops.md 2-1](docs/ops.md#2-1-플레이-전-확인-읽기만).

### VRF로 해결되지 않는 것 (남은 위험)

- **여러 지갑으로 무료 뽑기 반복(시빌).** 공정성 문제는 아니지만, VRF 요청마다 운영자 구독의 LINK가 듭니다. 주소당 하루 50판으로 한 지갑의 양을, 전체 합산 하루 한도(지금 100판)로 하루에 나갈 수 있는 LINK의 상한을 묶었습니다. 지갑을 늘리면 다른 사람이 그날 못 하게 만들 수는 있습니다(하루 단위 서비스 거부). 구독 잔액을 지켜보고 한도를 조정하거나, 필요하면 `setGlobalDailyLimit(0)`으로 멈춥니다.
- **콜백이 실패하면 그 주소의 판이 멈춥니다** (`inFlightRequest`가 안 풀림). 콜백 가스를 측정해 여유 있게 잡았습니다 (Sepolia 규칙 최악 약 50.6만, 배포값 800000). 그래도 멈추면 운영자가 1시간 뒤 `clearStuckPlay`로 그 판을 **무효** 처리합니다. 천장·판 수는 그대로이고, 오늘 한도에서 쓴 1판은 돌려주지 않습니다. 늦게 온 콜백은 무시됩니다. 다시 요청하는 방식은 결과를 고르게 되므로 쓰지 않습니다.
- **기다림.** Sepolia 블록은 약 12초이고, 확인 블록 수만큼 기다린 뒤 응답이 옵니다. 그래서 30초~1분 정도는 집게가 흔들리며 기다리고, 그보다 늦으면 timeout → [결과 확인]으로 넘어갑니다 (이미 구현됨).
- **운영자 신뢰.** 운영자는 확률·천장(상수)도, 판정에 들어가는 난수(코디네이터 고정)도 바꿀 수 없습니다. 할 수 있는 일은 서비스를 멈추는 쪽입니다: 하루 한도를 0으로, 구독을 바꾸거나 비워 콜백이 안 오게, 멈춘 판을 1시간 뒤 무효 처리. 무효 처리된 판은 같은 난수로 다시 판정되지 않으므로, VRF 노드가 결과를 보고 콜백을 보내지 않는 경우에만 운영자와 짜고 다시 뽑는 효과가 납니다 (Chainlink 노드를 믿는다는 전제). 이미지(`setImageBaseURI`)는 바꿀 수 있지만 등급·DNA·특성은 `tokenURI`에 온체인으로 남습니다.

### 프론트 연결

화면은 `GachaService`만 부릅니다. 컨트랙트 주소가 있으면 `ChainGachaService`(`src/lib/gacha/chainService.ts`)가 쓰입니다.

**진행 단계**: 집게 동작이 체인 단계를 따라갑니다. 지갑 서명을 기다리는 동안은 위에서 "지갑에서 승인해 주세요"를 띄우고(거절하면 내려가지 않음), 전송되면 내려가고, 블록 확인 1/3·2/3·3/3마다 한 칸씩 오므리며(집게 옆에 n/3), 난수가 오면 결과대로 들어 올립니다.
데스크톱은 조작판 가운데, 폰은 기계 아래 패널에 단계가 보입니다.

| 단계 | 언제 | 링크 |
| --- | --- | --- |
| 전송됨 | 서명 → `play()` 트랜잭션 접수 | 플레이 트랜잭션 (Etherscan) |
| 블록 확인 n/3 | 영수증의 `PlayRequested`로 requestId를 얻고, 확인 블록이 쌓이는 동안 | |
| 난수 도착 | `PlayResolved(requestId)` 발견 (VRF 콜백 = 판정·민팅) | 난수 트랜잭션 (Etherscan) |
| 공개 | 당첨: 카드가 뒤집힐 때 / 실패: 집게 연출이 끝날 때 | 카드에 토큰 링크 |

결과가 체인에 먼저 기록되더라도, 기다리는 판의 토큰과 천장 변화는 연출이 끝날 때까지 화면에 나오지 않습니다 (스포일러 방지).

| 상황 | 서비스가 던지는 것 | 화면 |
| --- | --- | --- |
| 지갑 없음 / 미연결 / 다른 네트워크 | — (`state.chain`) | 유리창 위 안내 + [지갑 연결]·[네트워크 전환], 기계 잠금 |
| 하루 한도 소진 | `GachaError("limit")` (보내기 전에 확인) | 유리창 위 "오늘 50판을 다 했어요 · 매일 오전 9시(한국시간) 초기화" |
| 전체 한도 소진 | `GachaError("limit")` (보내기 전에 확인, revert `GlobalDailyLimitReached`도 같은 처리) | 유리창 위 "오늘 전체 판이 다 찼어요", 사이드바에 모두 합친 판 수 |
| 지갑 서명 거절 | `GachaError("rejected")` | 빈 집게 복귀 + "판 수·천장 그대로" 알림 |
| RPC 실패 (전송 전) | `GachaError("network")` | 위와 같음 |
| `play()`는 들어갔는데 응답 대기 초과 (5분) | `GachaError("timeout", { requestId })` | 기계 잠금 + [결과 확인] → `resumePull()` |
| 새로고침·다른 기기 | — | 불러올 때 `resumePull()`: 저장값이 없으면 `playerInfo`의 대기 요청과 `PlayRequested` 로그로 찾아 이어 받기 |
| `ownerOf` 확인 실패 | `claimPrize`가 던짐 | 유리창 위 [다시 시도] |

컬렉션은 `PlayResolved(player)` 로그로 만들고 (소각한 토큰은 `Transfer(player → 0)`로 뺌), 공개 대기·이어 받기 정보만 localStorage에 (체인, 컨트랙트, 주소)별로 둡니다.

### 테스트와 배포

```bash
npm run test:contracts                 # forge test (퍼즈 1000회, 분포 20만 회 포함)

cd contracts && cp .env.example .env    # VRF_SUBSCRIPTION_ID 채우기
source .env
forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL                     # 시뮬레이션
forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --broadcast \
  --account <cast wallet 이름> --verify                                           # 실제 배포
```

배포 전 준비: [vrf.chain.link](https://vrf.chain.link)에서 Sepolia 구독을 만들고 테스트 LINK를 150개 이상 넣습니다 (최소 잔액 약 120 LINK, [Sepolia 실측값](#sepolia-실측값) 참고).
배포자가 구독 주인이면 스크립트가 컨슈머 등록까지 합니다.
배포할 때 `IMAGE_BASE_URI=https://<도메인>/api/penguin/`을 주면 스크립트가 `setImageBaseURI`까지 부릅니다.
(나중에 바꿀 때는 운영자가 `setImageBaseURI`를 직접 호출)
주소에 `"`, `\`, 제어문자가 있으면 `InvalidImageBaseURI`로 거절합니다 (`tokenURI` JSON에 그대로 들어가므로. URL에서는 `%22`처럼 인코딩해서 쓰면 됨).
바꾸면 지금까지 민팅된 범위에 ERC-4906 `BatchMetadataUpdate(1, totalMinted)`를 내보내 마켓이 메타데이터를 다시 읽게 합니다 (민팅 전이면 생략).

### 펭귄 이미지 API

`GET /api/penguin/{tokenId}` (또는 `{tokenId}.svg`)

| 응답 | 경우 |
| --- | --- |
| 200 `image/svg+xml` 600×600 | 체인에서 `dnaOf`·`gradeOf`를 읽어 카드와 같은 `PenguinSvg`로 그림. `Cache-Control: immutable` (DNA는 바뀌지 않음) |
| 404 | 없는 토큰 (또는 소각됨) |
| 400 | tokenId가 숫자가 아님 |
| 503 | 컨트랙트 주소가 설정되지 않음 (로컬 모드) |

라우트 핸들러는 서버 컴포넌트용 React로 돌아서 훅을 쓸 수 없습니다. 그래서 그림은 훅 없는 `PenguinSvg`로 그리고, 화면의 `PenguinArt`는 `useId`로 id만 붙여 같은 그림을 씁니다.
