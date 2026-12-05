import { DNA_DIGITS } from "./decode";

/**
 * 16자리 DNA 생성 (로컬 서비스용).
 *
 * 체인에서는 VRF 콜백이 받은 난수로 만든다:
 *   dna = randomWords[2] % 10**16  (words[0] 집게, words[1] 등급)
 * (2^256을 10^16으로 나눈 나머지라 치우침은 무시할 수준)
 *
 * 쓰지 않는 방법: uint256(keccak256(abi.encodePacked(to, tokenId, block.prevrandao))) % 10**16
 * - 같은 트랜잭션 안에서 값을 미리 알 수 있다. 공격 컨트랙트가 play()와 같은 트랜잭션에서
 *   똑같이 계산해 보고, 원하는 등급이 아니면 revert하면 무료로 무한히 다시 뽑을 수 있다.
 * - prevrandao는 블록을 만드는 쪽이 (내보낼지 말지로) 영향을 줄 수 있고,
 *   L2에서는 시퀀서가 정하는 값이라 난수라고 볼 수 없다.
 * - 결과가 요청과 같은 트랜잭션에서 정해지는 구조 자체가 문제라서, 요청과 판정을 다른 트랜잭션으로
 *   나누는 VRF(요청 → 다음 블록 이후 콜백)를 쓴다. README "온체인 구조" 참고.
 */
export function generateDna(rng: () => number = Math.random): string {
  let dna = "";
  for (let i = 0; i < DNA_DIGITS; i++) dna += Math.floor(rng() * 10);
  return dna;
}
