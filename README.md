# NFT 인형뽑기

오락실 인형뽑기 웹 게임. 집게로 펭귄 인형을 건지면, 16자리 DNA로 생김새가 정해진 NFT 카드가 됩니다.
1단계: 프론트엔드만 (지갑·블록체인 연결 없음, 컬렉션은 localStorage 저장).

## 실행

```bash
npm install
npm run dev          # http://localhost:3000
```

- 개발자 모드: http://localhost:3000/?debug=1
- 프로덕션 빌드: `npm run build && npm start`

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
  engine.ts              순수 판정 함수: resolvePull(성공 시 DNA 생성), applyOutcome, 천장
  storage.ts             localStorage 저장/불러오기 (키 nft-claw:v2)
  service.ts             GachaService 인터페이스 + LocalGachaService  ← 민팅 연결 지점
src/components/
  Game.tsx               화면 조립, 서비스 호출
  ClawMachine.tsx        집게 기계 애니메이션·조작
  PrizeReveal.tsx        카드 뒤집기 + 등급별 연출, 상세 카드 보기
  NftCard.tsx            NFT 카드 (상세 / 썸네일 / 뒷면)
  PenguinArt.tsx         펭귄 SVG 파츠 조합
  Collection.tsx         내 펭귄 목록 + 특성 도감
  Panels.tsx             확률표, 천장 카운터
```

## 다음 단계: Hardhat + Sepolia ERC-721

화면은 `GachaService` 인터페이스만 호출합니다. 민팅을 붙일 때는:

1. `service.ts`에 같은 인터페이스로 `MintingGachaService`를 만들고
   `claimPrize(owned)`에서 컨트랙트 `mint(to, dna, grade)`를 호출한 뒤 `tokenId`, `txHash`를 채워 돌려줍니다.
   (`OwnedPenguin`에 두 필드 자리가 이미 있고, 카드에 "민팅 대기" 대신 토큰 번호가 표시됩니다.)
2. `Game.tsx`의 `localGachaService` import만 바꿉니다.
3. 판정을 체인/서버로 옮기려면 `engine.ts`의 `resolvePull`을 대체하세요 (현재는 브라우저 `Math.random`이라 조작 가능).
4. DNA → 특성: `decode.ts` 상단 주석에 Solidity `geneAt` / `pick` 예시가 있습니다.
   `traits.ts`의 weight 표를 `uint8[3]` 상수 배열로 옮기면 `decodeDnaIndexes`와 같은 결과가 나옵니다.
   (DNA는 16자리라 JS에선 문자열, Solidity에선 `uint256 % 10**16`)
5. 메타데이터 `attributes`는 `decodeDna(dna, grade)` 결과(부위 이름, 특성 이름, 희귀도)를 그대로 쓰면 됩니다.
