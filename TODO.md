# 남은 할 일

마지막 작업: 2026-12-04. 브랜치 `feat/async-gacha-service` (origin에 푸시함, main에는 아직 합치지 않음, PR은 직접 생성).
여기까지 된 것: 컨트랙트(테스트 44개), ChainGachaService + 진행 단계 화면, 펭귄 SVG API, 로컬 체인 도구,
리뷰 조치(운영자 코디네이터 변경 차단, 전체 합산 하루 한도, 이미지 주소 검사, ERC-4906, 연습 모드 구분, 집게 동작 동기화).
**아직 Sepolia에 배포하지 않았습니다.** 아래 순서대로 하면 됩니다.

> 커밋하지 않은 로컬 파일: `docs/review-2026-12.md` (리뷰 + 조치 내역), `.claude/launch.json` (미리보기 서버 설정).
> 다른 컴퓨터에서 이어 할 거면 따로 옮겨 두기.

## 0. 시작 전 확인

- [ ] Foundry가 PATH에 있는지: `forge --version`
      없으면 `~/.zshrc`에 `export PATH="$PATH:$HOME/.foundry/bin"` 추가
      (Foundry는 `~/.foundry`에 설치돼 있고, 셸 설정에는 아직 안 넣었습니다)
- [ ] 다른 곳에서 받았다면 `git submodule update --init --recursive`
- [ ] `npm test` (62개), `npm run test:contracts` (44개) 통과 확인
- [ ] **Chainlink 값 대조 (리뷰 3-21):** `contracts/script/Deploy.s.sol:32-34`에 박힌
      Sepolia 코디네이터 `0x9DdfaCa8183c41ad55329BdeeD9F6A8d53168B1B`와 key hash가
      docs.chain.link의 VRF v2.5 Sepolia 값과 같은지. 다르면 코드 대신 `VRF_COORDINATOR`, `VRF_KEY_HASH` 환경변수로
- [ ] (선택) `npm run chain:local`로 로컬 체인에서 한 번 플레이해 보기

## 1. 배포 전에 정할 것

- [ ] **Next 앱을 어디에 띄울지** (예: Vercel). 정해지면 `IMAGE_BASE_URI=https://<도메인>/api/penguin/`
      정하지 않으면 이미지 없이 배포하고, 나중에 `setImageBaseURI`로 붙입니다 (아래 7번)
- [ ] **배포·운영 지갑:** 이 지갑이 컨트랙트 운영자(owner)가 됩니다. VRF 구독 주인과 같으면 컨슈머 등록까지 스크립트가 합니다
      (멀티시그 여부는 미정. EOA로 배포하고 나중에 2단계 소유권 이전으로 옮길 수 있음)
- [ ] **전체 하루 한도 `GLOBAL_DAILY_LIMIT`:** 모든 주소 합산 하루 판 수 (기본 1000, 0이면 전체 멈춤)
      한 판 LINK 비용을 아직 모르므로 처음엔 작게(예: 100) 시작해도 됨. 배포 뒤 `setGlobalDailyLimit`으로 변경 가능

## 2. 배포 순서 (Sepolia)

1. [ ] **배포 지갑에 Sepolia ETH 넣기.** 예전 시뮬레이션 추정치는 약 0.005 ETH였지만 그 뒤 컨트랙트가 커졌으니
       아래 시뮬레이션 출력으로 다시 확인. 여유 있게 0.05 이상
2. [ ] **VRF 구독 만들기:** https://vrf.chain.link → Sepolia → Create Subscription
   - 테스트 LINK: https://faucets.chain.link/sepolia → 구독에 Fund
   - 구독 번호(Subscription ID)를 적어 두기
3. [ ] **배포 키를 keystore로 가져오기** (개인키를 .env에 두지 않음)
   ```bash
   cast wallet import deployer --interactive
   ```
4. [ ] **환경변수**
   ```bash
   cd contracts
   cp .env.example .env
   # 필수: VRF_SUBSCRIPTION_ID, ETHERSCAN_API_KEY
   # 선택: IMAGE_BASE_URI (끝에 / 포함), GLOBAL_DAILY_LIMIT (기본 1000), DAILY_LIMIT (기본 50)
   source .env
   ```
   - `IMAGE_BASE_URI`에 `"`, `\`, 제어문자가 있으면 `InvalidImageBaseURI`로 배포가 실패합니다 (URL에선 `%22`처럼 인코딩)
5. [ ] **시뮬레이션**
   ```bash
   forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL
   ```
   - 출력 확인: `requestConfirmations` 3, `callbackGasLimit` 300000, `dailyLimit`·`globalDailyLimit`·`imageBaseURI`가 의도한 값인지
6. [ ] **실제 배포**
   ```bash
   forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --broadcast \
     --account deployer --sender <배포 지갑 주소> --verify
   ```
   - 출력의 `PenguinClaw` 주소를 적어 두기
   - 배포 블록 번호: `broadcast/Deploy.s.sol/11155111/run-latest.json`의 `receipts[0].blockNumber` (16진수 → 10진수로)
   - "consumer added"가 안 나왔으면 vrf.chain.link에서 구독에 컨트랙트 주소를 컨슈머로 직접 추가
7. [ ] (이미지 없이 배포했다면) 나중에:
   ```bash
   cast send <PenguinClaw> "setImageBaseURI(string)" "https://<도메인>/api/penguin/" --account deployer --rpc-url $SEPOLIA_RPC_URL
   ```
   - 이미 민팅된 토큰이 있으면 ERC-4906 `BatchMetadataUpdate`가 같이 나갑니다
8. [ ] **Next 앱 환경변수** (호스팅 설정, 로컬은 `.env.local`). `NEXT_PUBLIC_*`는 빌드할 때 박히므로 바꾸면 다시 빌드
   ```
   NEXT_PUBLIC_CLAW_ADDRESS=<PenguinClaw 주소>
   NEXT_PUBLIC_CHAIN_ID=11155111
   NEXT_PUBLIC_RPC_URL=<키 없는 공개 Sepolia RPC>
   NEXT_PUBLIC_CLAW_FROM_BLOCK=<배포 블록 번호, 10진수>
   CLAW_RPC_URL=<키가 든 RPC가 있으면 여기에만 (서버 전용)>
   ```
   - **`NEXT_PUBLIC_CLAW_FROM_BLOCK` 꼭 넣기 (리뷰 3-18).** 비우면 0번 블록부터 로그를 훑어 요청이 수천 번 나감
   - **API 키가 든 RPC는 `CLAW_RPC_URL`에만 (리뷰 3-17).** `NEXT_PUBLIC_*`는 브라우저 번들에 들어가 키가 공개됨
9. [ ] 앱 배포 (배포 빌드에서는 `?debug=1`이 자동으로 꺼짐. `?local=1` 연습 모드는 남음)

## 3. 배포 후 확인 (Sepolia 실제 플레이)

- [ ] 지갑 연결 → "50판 남음", "모두 합쳐 오늘 0 / N판", "매일 오전 9시(한국시간) 초기화" 표시. 연습 모드 띠는 **없어야** 함
- [ ] 한 판: 서명 중엔 집게가 위에서 대기 → 전송 → 하강 → 블록 확인 1/3·2/3·3/3마다 오므림 → 난수 도착 → 공개 (예상 30초~1분)
- [ ] 사이드바 "오늘 n판"이 결과보다 먼저(play 영수증 직후) 올라가는지
- [ ] 플레이·난수 트랜잭션 Etherscan 링크, 카드의 토큰 링크가 열리는지
- [ ] Etherscan에서 컨트랙트 검증(Verified) 표시
- [ ] **실제 콜백 가스 확인:** 난수 트랜잭션에서 콜백이 쓴 가스가 300k 한도 안에 여유 있게 들어가는지
      (Foundry 측정값: 최악 약 139k. 모자라면 `setCallbackGasLimit`)
- [ ] **한 판당 LINK:** 구독 잔액이 한 판에 얼마씩 줄어드는지 → 이 값으로 `setGlobalDailyLimit` 정하고 충전 계획 세우기
- [ ] `/api/penguin/1`이 그림을 돌려주는지, `tokenURI(1)`의 image가 그 주소인지, `supportsInterface(0x49064906)`이 true인지
- [ ] 새로고침해도 컬렉션·천장이 그대로인지 (로그에서 복원)

## 운영 메모

- 서비스를 멈춰야 하면: `setGlobalDailyLimit(0)` (진행 중인 판은 그대로 판정됨)
- 전체 하루 한도는 한 판 LINK 비용을 확인한 뒤 `setGlobalDailyLimit`으로 맞추기
- 콜백이 1시간 넘게 안 오는 판: `clearStuckPlay(<플레이어 주소>)` (무효 처리, 재요청 안 함)
- **운영자도 코디네이터를 바꿀 수 없음.** VRF 버전을 옮길 땐 Chainlink의 `migrate` 절차 또는 재배포 (그때 문서 확인)
- 공개 RPC가 `getLogs` 범위 제한으로 실패하면: `logChunk`를 줄이기. 키가 든 RPC를 브라우저용(`NEXT_PUBLIC_RPC_URL`)으로 쓰면 키가 공개되므로,
  쓰려면 RPC 제공자가 지원하는 도메인 제한을 건 키로

## 알려진 작은 문제

- [ ] 로컬 anvil에서는 네트워크 이름이 "Foundry"로 보임 (Sepolia에서는 "Sepolia")
- [ ] `next build` 도중 Next가 `next upgrade --agent=security`를 권함 (Next 16.4.3 보안 권고 해당 여부 확인 필요)

## 나중에 (이번 범위 밖)

- 온체인 SVG (`tokenURI`에 그림까지 넣기, 지금은 API)
- 리뷰 낮은 항목: 운영 지갑 멀티시그(3-2), `nativePayment = true` 테스트(3-8), 그림 API 요청 수 제한(3-16), 확정 안 된 블록 로그 표시(3-19)
- 교배, 로열티, 페이마스터(가스비 대납), 인덱서 — 이전에 범위에서 제외
- 확률 검증 페이지 (`previewJudge`로 난수 → 결과 재계산을 화면에서)
