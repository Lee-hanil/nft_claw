// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

/// @title ERC-5192 Minimal Soulbound NFTs
/// @dev interfaceId = 0xb45a3c0e
interface IERC5192 {
    /// 토큰이 잠기면(전송 불가) 발생
    event Locked(uint256 tokenId);
    /// 토큰 잠금이 풀리면 발생 (이 컨트랙트에서는 일어나지 않음)
    event Unlocked(uint256 tokenId);

    /// 잠긴 토큰이면 true. 없는 토큰이면 revert
    function locked(uint256 tokenId) external view returns (bool);
}
