import { DNA_DIGITS } from "./decode";

/**
 * 16자리 DNA 생성.
 * 컨트랙트로 옮기면 예: uint256(keccak256(abi.encodePacked(to, tokenId, block.prevrandao))) % 10**16
 * (실서비스 확률이 걸린 경우 Chainlink VRF 권장)
 */
export function generateDna(rng: () => number = Math.random): string {
  let dna = "";
  for (let i = 0; i < DNA_DIGITS; i++) dna += Math.floor(rng() * 10);
  return dna;
}
