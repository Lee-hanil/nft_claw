# 남은 할 일

마지막 작업: 2026-10-30. 브랜치 `feat/async-gacha-service` (main에 아직 합치지 않음, 푸시 안 함).
여기까지 된 것: 컨트랙트(테스트 33개), ChainGachaService + 진행 단계 화면, 펭귄 SVG API, 로컬 체인 도구.
**아직 Sepolia에 배포하지 않았습니다.** 아래 순서대로 하면 됩니다.

## 시작 전 확인

- [ ] Foundry가 PATH에 있는지: `forge --version`
      없으면 `~/.zshrc`에 `export PATH="$PATH:$HOME/.foundry/bin"` 추가
      (Foundry는 `~/.foundry`에 설치돼 있고, 셸 설정에는 아직 안 넣었습니다)
- [ ] 다른 곳에서 받았다면 `git submodule update --init --recursive`
- [ ] `npm test`, `npm run test:contracts` 통과 확인
- [ ] (선택) `npm run chain:local`로 로컬 체인에서 한 번 플레이해 보기

## 배포 전에 정할 것

- [ ] **Next 앱을 어디에 띄울지** (예: Vercel). 정해지면 `IMAGE_BASE_URI=https://<도메인>/api/penguin/`
      정하지 않으면 이미지 없이 배포하고, 나중에 `setImageBaseURI`로 붙입니다 (아래 5번)
- [ ] **배포·운영 지갑:** 이 지갑이 컨트랙트 운영자(owner)가 됩니다. VRF 구독 주인과 같으면 컨슈머 등록까지 스크립트가 합니다

## 배포 순서 (Sepolia)

1. [ ] **배포 지갑에 Sepolia ETH 넣기.** 배포에 약 0.005 ETH가 듭니다 (시뮬레이션 추정치). 여유 있게 0.05 이상
2. [ ] **VRF 구독 만들기:** https://vrf.chain.link → Sepolia → Create Subscription
   - 테스트 LINK: https://faucets.chain.link/sepolia → 구독에 Fund
   - 구독 번호(Subscription ID)를 적어 두기
3. [ ] **배포 키를 keystore로 가져오기** (개인키를 .env에 두지 않음)
   ```bash
   cast wallet import deployer --interactive
   ```
4. [ ] **배포**
   ```bash
   cd contracts
   cp .env.example .env     # VRF_SUBSCRIPTION_ID, IMAGE_BASE_URI, ETHERSCAN_API_KEY 채우기 (GLOBAL_DAILY_LIMIT 기본 1000)
   source .env
   forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL                 # 시뮬레이션: requestConfirmations 3이 나오는지 확인
   forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --broadcast \
     --account deployer --sender <배포 지갑 주소> --verify                        # 실제 배포
   ```
   - 출력의 `PenguinClaw` 주소를 적어 두기
   - 배포 블록 번호: `broadcast/Deploy.s.sol/11155111/run-latest.json`의 `receipts[0].blockNumber` (16진수)
   - "consumer added"가 안 나왔으면 vrf.chain.link에서 구독에 컨트랙트 주소를 컨슈머로 직접 추가
5. [ ] (이미지 없이 배포했다면) 나중에:
   ```bash
   cast send <PenguinClaw> "setImageBaseURI(string)" "https://<도메인>/api/penguin/" --account deployer --rpc-url $SEPOLIA_RPC_URL
   ```
6. [ ] **Next 앱 환경변수** (호스팅 설정, 로컬은 `.env.local`). `NEXT_PUBLIC_*`는 빌드할 때 박히므로 바꾸면 다시 빌드
   ```
   NEXT_PUBLIC_CLAW_ADDRESS=<PenguinClaw 주소>
   NEXT_PUBLIC_CHAIN_ID=11155111
   NEXT_PUBLIC_RPC_URL=<Sepolia RPC>
   NEXT_PUBLIC_CLAW_FROM_BLOCK=<배포 블록 번호, 10진수>
   ```
7. [ ] 앱 배포

## 배포 후 확인 (Sepolia 실제 플레이)

- [ ] 지갑 연결 → "오늘의 플레이 50판 남음", "매일 오전 9시(한국시간) 초기화" 표시
- [ ] 한 판: 전송됨 → 블록 확인 1/3·2/3·3/3 → 난수 도착 → 공개 (예상 30초~1분)
- [ ] 플레이·난수 트랜잭션 Etherscan 링크, 카드의 토큰 링크가 열리는지
- [ ] **실제 콜백 가스 확인:** 난수 트랜잭션에서 콜백이 쓴 가스가 300k 한도 안에 여유 있게 들어가는지
      (Foundry 측정값: 최악 약 139k. 모자라면 `setCallbackGasLimit`)
- [ ] `/api/penguin/1`이 그림을 돌려주는지, `tokenURI(1)`의 image가 그 주소인지
- [ ] Etherscan에서 컨트랙트 검증(Verified) 표시
- [ ] 새로고침해도 컬렉션·천장이 그대로인지 (로그에서 복원)
- [ ] 구독 LINK 잔액이 한 판에 얼마씩 줄어드는지 보고 충전 계획 세우기

## 운영 메모

- 서비스를 멈춰야 하면: `setGlobalDailyLimit(0)` (진행 중인 판은 그대로 판정됨)
- 전체 하루 한도(기본 1000판)는 한 판 LINK 비용을 확인한 뒤 `setGlobalDailyLimit`으로 맞추기
- 콜백이 1시간 넘게 안 오는 판: `clearStuckPlay(<플레이어 주소>)` (무효 처리, 재요청 안 함)
- 공개 RPC가 `getLogs` 범위 제한으로 실패하면: Alchemy·Infura RPC를 쓰거나 `logChunk`를 줄이기

## 알려진 작은 문제

- [ ] 로컬 anvil에서는 네트워크 이름이 "Foundry"로 보임 (Sepolia에서는 "Sepolia")

## 나중에 (이번 범위 밖)

- 온체인 SVG (`tokenURI`에 그림까지 넣기, 지금은 API)
- 교배, 로열티, 페이마스터(가스비 대납), 인덱서 — 이전에 범위에서 제외
- 확률 검증 페이지 (`previewJudge`로 난수 → 결과 재계산을 화면에서)
