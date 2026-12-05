// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Burnable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Burnable.sol";
import {IERC165} from "@openzeppelin/contracts/interfaces/IERC165.sol";
import {IERC721} from "@openzeppelin/contracts/interfaces/IERC721.sol";
import {IERC4906} from "@openzeppelin/contracts/interfaces/IERC4906.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {VRFV2PlusClient} from "@chainlink/contracts/src/v0.8/vrf/dev/libraries/VRFV2PlusClient.sol";
import {ClawRules} from "./ClawRules.sol";
import {PenguinDna} from "./PenguinDna.sol";
import {VRFConsumerCoordinatorOnly} from "./VRFConsumerCoordinatorOnly.sol";
import {PenguinTraits} from "./generated/PenguinTraits.sol";
import {IERC5192} from "./interfaces/IERC5192.sol";

/// @title NFT 인형뽑기 펭귄
/// @notice 무료 뽑기. play()로 VRF 난수를 요청하고, 판정(집게·등급·DNA·천장)과 민팅은 VRF 콜백 안에서 한 번에 한다.
///         토큰은 전송할 수 없다 (ERC-5192 소울바운드). 소각은 주인만 할 수 있다.
/// @dev 결과를 보고 되돌리는 공격에 대한 설계는 README "온체인 구조" 참고.
///      핵심: play() 트랜잭션 안에는 결과가 없고, 콜백은 외부 호출을 하지 않으며(_mint) 절대 revert하지 않는다.
///      운영자도 코디네이터를 바꿀 수 없다 (VRFConsumerCoordinatorOnly). 바꾸면 난수를 직접 넣을 수 있기 때문.
contract PenguinClaw is ERC721, ERC721Burnable, VRFConsumerCoordinatorOnly, IERC5192, IERC4906 {
    using Strings for uint256;

    // ── 오류·이벤트 ───────────────────────────────────────────

    error PlayInFlight(uint256 requestId);
    error DailyLimitReached(uint16 limit);
    /// 모든 주소를 합친 오늘(UTC) 판 수가 한도에 닿음
    error GlobalDailyLimitReached(uint32 limit);
    error Soulbound();
    error NoPlayInFlight();
    error NotStuckYet(uint64 requestedAt);
    error CallbackGasTooLow(uint32 minimum);
    /// 이미지 주소에 JSON을 깨는 문자(", \, 제어문자 0x00-0x1F)가 있음. index는 그 바이트 위치
    error InvalidImageBaseURI(uint256 index);

    event PlayRequested(address indexed player, uint256 indexed requestId);
    /// @param tokenId 실패면 0
    event PlayResolved(
        address indexed player, uint256 indexed requestId, bool win, uint8 grade, uint64 dna, uint256 tokenId, bool pity
    );
    /// 콜백이 오지 않아 운영자가 무효 처리한 판 (판정·천장 변화 없음)
    event PlayCleared(address indexed player, uint256 indexed requestId);
    event DailyLimitChanged(uint16 limit);
    event GlobalDailyLimitChanged(uint32 limit);
    event SubscriptionChanged(uint256 subscriptionId);
    event CallbackGasLimitChanged(uint32 gasLimit);
    event ImageBaseURIChanged(string uri);

    // ── 상수·설정 ─────────────────────────────────────────────

    /// 콜백이 이만큼 지나도 안 오면 운영자가 무효 처리할 수 있다 (정상 응답은 몇 분 안에 온다)
    uint64 public constant STUCK_AFTER = 1 hours;
    /// 콜백 가스 한도의 하한 (측정값 + 여유, test/PenguinClaw.t.sol 참고)
    uint32 public constant MIN_CALLBACK_GAS = 200_000;

    bytes32 public immutable keyHash;
    uint16 public immutable requestConfirmations;
    bool public immutable nativePayment;
    uint256 public subscriptionId;
    uint32 public callbackGasLimit;

    /// 주소당 하루(UTC) 플레이 수. 0이면 사실상 일시 정지
    uint16 public dailyLimit;
    string public imageBaseURI;

    // ── 상태 ──────────────────────────────────────────────────

    struct Player {
        uint32 day; // block.timestamp / 1 days
        uint16 playsToday;
        uint16 pity; // 레어 미만이 이어진 판 수
        uint32 plays; // 판정이 끝난 총 판 수
    }

    /// 모든 주소를 합친 하루 판 수와 한도. play()가 한 번에 읽고 쓰도록 슬롯 하나에 담는다
    struct Global {
        uint32 day; // block.timestamp / 1 days
        uint32 playsToday;
        uint32 limit; // 0이면 전체 멈춤
    }

    struct Request {
        address player;
        uint64 requestedAt;
    }

    struct Token {
        uint64 dna;
        uint8 grade;
    }

    mapping(address => Player) private s_players;
    Global private s_global;
    /// 결과를 기다리는 요청 (0이면 없음). 주소당 하나만
    mapping(address => uint256) public inFlightRequest;
    mapping(uint256 => Request) public requests;
    mapping(uint256 => Token) private s_tokens;
    uint256 public totalMinted;

    constructor(
        address vrfCoordinator,
        bytes32 keyHash_,
        uint256 subscriptionId_,
        uint16 requestConfirmations_,
        uint32 callbackGasLimit_,
        bool nativePayment_,
        uint16 dailyLimit_,
        uint32 globalDailyLimit_
    ) ERC721(unicode"NFT 인형뽑기 펭귄", "CLAWPENG") VRFConsumerCoordinatorOnly(vrfCoordinator) {
        if (callbackGasLimit_ < MIN_CALLBACK_GAS) revert CallbackGasTooLow(MIN_CALLBACK_GAS);
        keyHash = keyHash_;
        subscriptionId = subscriptionId_;
        requestConfirmations = requestConfirmations_;
        callbackGasLimit = callbackGasLimit_;
        nativePayment = nativePayment_;
        dailyLimit = dailyLimit_;
        s_global.limit = globalDailyLimit_;
    }

    // ── 플레이 ────────────────────────────────────────────────

    /// @notice 한 판 플레이. 결과는 이 트랜잭션이 아니라 VRF 콜백(PlayResolved)에서 정해진다.
    function play() external returns (uint256 requestId) {
        uint256 pending = inFlightRequest[msg.sender];
        if (pending != 0) revert PlayInFlight(pending);

        Player storage p = s_players[msg.sender];
        // forge-lint: disable-next-line(unsafe-typecast) 일(day) 단위라 uint32로 1100만 년 이상 버틴다
        uint32 today = uint32(block.timestamp / 1 days);
        if (p.day != today) {
            p.day = today;
            p.playsToday = 0;
        }
        if (p.playsToday >= dailyLimit) revert DailyLimitReached(dailyLimit);
        ++p.playsToday;

        // 전체 합산 한도: 지갑을 여러 개 만들어 VRF 비용(구독 LINK)을 소진시키는 것을 하루 단위로 묶는다
        Global memory gl = s_global;
        if (gl.day != today) {
            gl.day = today;
            gl.playsToday = 0;
        }
        if (gl.playsToday >= gl.limit) revert GlobalDailyLimitReached(gl.limit);
        ++gl.playsToday;
        s_global = gl;

        // 코디네이터는 신뢰하는 주소이고 요청 중 다시 부르지 않는다. requestId는 이 호출의 결과라 그 전에 기록할 수 없다
        // forge-lint: disable-start(reentrancy-no-eth, reentrancy-events)
        requestId = s_vrfCoordinator.requestRandomWords(
            VRFV2PlusClient.RandomWordsRequest({
                keyHash: keyHash,
                subId: subscriptionId,
                requestConfirmations: requestConfirmations,
                callbackGasLimit: callbackGasLimit,
                numWords: ClawRules.NUM_WORDS,
                extraArgs: VRFV2PlusClient._argsToBytes(VRFV2PlusClient.ExtraArgsV1({nativePayment: nativePayment}))
            })
        );
        inFlightRequest[msg.sender] = requestId;
        // forge-lint: disable-next-line(unsafe-typecast) 초 단위 타임스탬프는 uint64에 충분히 들어간다
        requests[requestId] = Request({player: msg.sender, requestedAt: uint64(block.timestamp)});
        emit PlayRequested(msg.sender, requestId);
        // forge-lint: disable-end(reentrancy-no-eth, reentrancy-events)
    }

    /// @dev VRF 콜백. 실패한 콜백은 다시 오지 않으므로 어떤 경우에도 revert하지 않는다.
    ///      외부 호출 없음(_mint는 받는 쪽 컨트랙트를 부르지 않는다), 반복문 없음.
    function fulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) internal override {
        address player = requests[requestId].player;
        // 모르는 요청이거나 이미 무효 처리된 요청: 무시
        if (player == address(0) || randomWords.length < ClawRules.NUM_WORDS) return;
        delete requests[requestId];
        delete inFlightRequest[player];

        Player storage p = s_players[player];
        ClawRules.Result memory r = ClawRules.judge(p.pity, randomWords[0], randomWords[1], randomWords[2]);
        p.pity = ClawRules.nextPity(p.pity, r);
        ++p.plays;

        uint256 tokenId = 0; // 실패면 0
        if (r.win) {
            tokenId = ++totalMinted;
            s_tokens[tokenId] = Token({dna: r.dna, grade: r.grade});
            // _safeMint를 쓰면 받는 컨트랙트의 onERC721Received가 불리고, 거기서 revert해 결과를 버릴 수 있다 (README 공격 표)
            // forge-lint: disable-next-line(unsafe-oz-erc721-mint)
            _mint(player, tokenId);
            emit Locked(tokenId);
        }
        emit PlayResolved(player, requestId, r.win, r.grade, r.dna, tokenId, r.pity);
    }

    // ── 조회 ──────────────────────────────────────────────────

    /// @return pity 천장 카운터
    /// @return plays 판정이 끝난 총 판 수
    /// @return playsToday 오늘(UTC) 플레이 수
    /// @return limit 하루 한도
    /// @return pendingRequest 결과를 기다리는 요청 (0이면 없음)
    function playerInfo(address player)
        external
        view
        returns (uint16 pity, uint32 plays, uint16 playsToday, uint16 limit, uint256 pendingRequest)
    {
        Player memory p = s_players[player];
        // forge-lint: disable-next-line(unsafe-typecast, block-timestamp) play()와 같은 일 단위
        playsToday = p.day == uint32(block.timestamp / 1 days) ? p.playsToday : 0;
        return (p.pity, p.plays, playsToday, dailyLimit, inFlightRequest[player]);
    }

    /// @notice 판정 규칙을 누구나 다시 계산해 볼 수 있게 (VRF 난수 → 결과 검증용)
    /// @notice 모든 주소를 합친 오늘(UTC) 판 수와 한도
    function globalPlayInfo() external view returns (uint32 playsToday, uint32 limit) {
        Global memory gl = s_global;
        // forge-lint: disable-next-line(unsafe-typecast, block-timestamp) play()와 같은 일 단위
        playsToday = gl.day == uint32(block.timestamp / 1 days) ? gl.playsToday : 0;
        return (playsToday, gl.limit);
    }

    function globalDailyLimit() external view returns (uint32) {
        return s_global.limit;
    }

    function previewJudge(uint16 pity, uint256[3] calldata words)
        external
        pure
        returns (bool win, uint8 grade, uint64 dna, bool pityTriggered)
    {
        ClawRules.Result memory r = ClawRules.judge(pity, words[0], words[1], words[2]);
        return (r.win, r.grade, r.dna, r.pity);
    }

    function dnaOf(uint256 tokenId) external view returns (uint64) {
        _requireOwned(tokenId);
        return s_tokens[tokenId].dna;
    }

    function gradeOf(uint256 tokenId) external view returns (uint8) {
        _requireOwned(tokenId);
        return s_tokens[tokenId].grade;
    }

    /// @notice 부위 순서대로 특성 인덱스 8개 (프론트 decodeDnaIndexes와 같음)
    function traitsOf(uint256 tokenId) external view returns (uint8[8] memory) {
        _requireOwned(tokenId);
        Token memory t = s_tokens[tokenId];
        return PenguinDna.traitIndexes(t.dna, t.grade);
    }

    /// @inheritdoc IERC5192
    function locked(uint256 tokenId) external view returns (bool) {
        _requireOwned(tokenId);
        return true;
    }

    /// @notice 메타데이터를 체인에서 바로 만든다 (특성 이름 포함). 이미지는 imageBaseURI가 있을 때만
    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        Token memory t = s_tokens[tokenId];
        uint8[8] memory idx = PenguinDna.traitIndexes(t.dna, t.grade);

        string memory attrs = string.concat(
            unicode'{"trait_type":"등급","value":"',
            _gradeLabel(t.grade),
            '"},{"trait_type":"DNA","value":"',
            _dnaString(t.dna),
            '"}'
        );
        for (uint256 part; part < PenguinTraits.PARTS; ++part) {
            attrs = string.concat(
                attrs,
                ',{"trait_type":"',
                PenguinTraits.partLabel(part),
                '","value":"',
                PenguinTraits.variantName(part, idx[part]),
                '"}'
            );
        }
        string memory image =
            bytes(imageBaseURI).length == 0 ? "" : string.concat(',"image":"', imageBaseURI, tokenId.toString(), '"');
        string memory json =
            string.concat(unicode'{"name":"펭귄 #', tokenId.toString(), '"', image, ',"attributes":[', attrs, "]}");
        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }

    /// @dev ERC-4906은 이벤트만 있는 표준이라 ID가 함수에서 나오지 않고 0x49064906으로 정해져 있다 (EIP-4906)
    bytes4 private constant ERC4906_INTERFACE_ID = 0x49064906;

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, IERC165) returns (bool) {
        return interfaceId == type(IERC5192).interfaceId || interfaceId == ERC4906_INTERFACE_ID
            || super.supportsInterface(interfaceId);
    }

    // ── 소울바운드 ────────────────────────────────────────────

    /// @dev 민팅(from = 0)과 소각(to = 0)만 허용. 주인 사이 전송은 막는다
    function _update(address to, uint256 tokenId, address auth) internal override returns (address from) {
        from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) revert Soulbound();
        from = super._update(to, tokenId, auth);
        if (to == address(0)) delete s_tokens[tokenId];
    }

    /// @dev 옮길 수 없는 토큰이라 승인도 받지 않는다 (소각은 주인만)
    function approve(address, uint256) public pure override(ERC721, IERC721) {
        revert Soulbound();
    }

    function setApprovalForAll(address, bool) public pure override(ERC721, IERC721) {
        revert Soulbound();
    }

    // ── 운영자 ────────────────────────────────────────────────

    /// @notice 하루 한도 변경. 0이면 새 플레이를 막는다 (진행 중인 요청은 그대로 판정됨)
    function setDailyLimit(uint16 limit) external onlyOwner {
        dailyLimit = limit;
        emit DailyLimitChanged(limit);
    }

    /// @notice 앞으로의 요청에만 적용된다 (판정 규칙과 무관)
    /// @notice 모든 주소를 합친 하루 한도. 0이면 전체 멈춤 (진행 중인 판은 그대로 판정됨)
    function setGlobalDailyLimit(uint32 limit) external onlyOwner {
        s_global.limit = limit;
        emit GlobalDailyLimitChanged(limit);
    }

    function setSubscriptionId(uint256 subscriptionId_) external onlyOwner {
        subscriptionId = subscriptionId_;
        emit SubscriptionChanged(subscriptionId_);
    }

    function setCallbackGasLimit(uint32 gasLimit) external onlyOwner {
        if (gasLimit < MIN_CALLBACK_GAS) revert CallbackGasTooLow(MIN_CALLBACK_GAS);
        callbackGasLimit = gasLimit;
        emit CallbackGasLimitChanged(gasLimit);
    }

    /// @dev tokenURI는 이 값을 JSON 문자열 안에 그대로 이어 붙이므로, JSON을 깨는 문자는 여기서 거절한다.
    ///      이 문자들은 URL에 그대로 쓸 수 없어 원래 %22 등으로 인코딩해야 한다 (RFC 3986)
    function setImageBaseURI(string calldata uri) external onlyOwner {
        bytes calldata b = bytes(uri);
        for (uint256 i; i < b.length; ++i) {
            bytes1 c = b[i];
            // forge-lint: disable-next-line(require-revert-in-loop) 첫 잘못된 문자에서 바로 멈추고 위치를 알려 준다 (운영자만, 드물게 호출)
            if (c < 0x20 || c == '"' || c == "\\") revert InvalidImageBaseURI(i);
        }
        imageBaseURI = uri;
        emit ImageBaseURIChanged(uri);
        // 이미지 주소는 tokenURI JSON의 image 필드라, 바뀌면 지금까지 민팅된 토큰의 메타데이터가 모두 바뀐다 (ERC-4906).
        // 소각된 번호가 범위에 섞여도 마켓은 그 토큰을 못 읽고 넘어갈 뿐이다. 앞으로 민팅될 토큰은 처음부터 새 주소를 쓴다
        uint256 minted = totalMinted;
        if (minted != 0) emit BatchMetadataUpdate(1, minted);
    }

    /// @notice 콜백이 STUCK_AFTER가 지나도 오지 않은 판을 무효 처리해 그 주소가 다시 플레이할 수 있게 한다.
    /// @dev 다시 요청하지 않는다 (다시 요청하면 결과를 고르는 셈). 천장·판 수는 바뀌지 않는다.
    ///      대기 시간이 있어서, 멤풀에 보인 콜백을 보고 운영자가 끼어들어 결과를 막을 수도 없다.
    function clearStuckPlay(address player) external onlyOwner {
        uint256 requestId = inFlightRequest[player];
        if (requestId == 0) revert NoPlayInFlight();
        uint64 requestedAt = requests[requestId].requestedAt;
        // 검증자가 바꿀 수 있는 폭(초 단위)은 1시간 대기에 비해 무시할 수 있다
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp < requestedAt + STUCK_AFTER) revert NotStuckYet(requestedAt);
        delete requests[requestId];
        delete inFlightRequest[player];
        emit PlayCleared(player, requestId);
    }

    // ── 내부 ──────────────────────────────────────────────────

    function _gradeLabel(uint8 grade) private pure returns (string memory) {
        if (grade == ClawRules.GRADE_LEGENDARY) return unicode"전설";
        if (grade == ClawRules.GRADE_RARE) return unicode"레어";
        return unicode"일반";
    }

    /// 앞자리 0을 살린 16자리
    function _dnaString(uint64 dna) private pure returns (string memory) {
        bytes memory out = new bytes(16);
        uint256 v = dna;
        for (uint256 i = 16; i > 0; --i) {
            // forge-lint: disable-next-line(unsafe-typecast) 48 + 0~9
            out[i - 1] = bytes1(uint8(48 + (v % 10)));
            v /= 10;
        }
        return string(out);
    }
}
