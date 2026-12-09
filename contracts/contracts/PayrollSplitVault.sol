// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract PayrollSplitVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant MAX_BPS = 10_000;
    IERC20 public immutable token;
    uint256 public nextStreamId = 1;

    struct Stream {
        address employer;
        address recipient;
        uint256 totalAmount;
        uint256 withdrawn;
        uint64 startTime;
        uint64 cliffTime;
        uint64 endTime;
        bool paused;
        uint64 pausedAt;
        uint64 totalPausedDuration;
        bool canceled;
    }

    struct SplitRule {
        address taxVault;
        uint16 taxBps;
        address savingsVault;
        uint16 savingsBps;
    }

    mapping(uint256 => Stream) public streams;
    mapping(uint256 => SplitRule) public splitRules;

    event StreamCreated(uint256 indexed streamId, address indexed employer, address indexed recipient, uint256 totalAmount, uint64 startTime, uint64 cliffTime, uint64 endTime);
    event SplitRuleUpdated(uint256 indexed streamId, address taxVault, uint16 taxBps, address savingsVault, uint16 savingsBps);
    event StreamClaimed(uint256 indexed streamId, uint256 totalClaimed, uint256 taxAmount, uint256 savingsAmount, uint256 netAmount);
    event StreamPaused(uint256 indexed streamId, uint64 pausedAt);
    event StreamResumed(uint256 indexed streamId, uint64 resumedAt, uint64 totalPausedDuration);
    event StreamCanceled(uint256 indexed streamId, uint256 recipientPayout, uint256 employerRefund);

    constructor(address _token) {
        require(_token != address(0), "INVALID_TOKEN");
        token = IERC20(_token);
    }

    function createStream(address recipient, uint256 totalAmount, uint64 startTime, uint64 cliffTime, uint64 endTime) external nonReentrant returns (uint256 streamId) {
        require(recipient != address(0), "INVALID_RECIPIENT");
        require(totalAmount > 0, "ZERO_AMOUNT");
        require(endTime > startTime, "INVALID_TIME_RANGE");
        require(cliffTime >= startTime && cliffTime <= endTime, "INVALID_CLIFF");

        streamId = nextStreamId++;
        streams[streamId] = Stream(msg.sender, recipient, totalAmount, 0, startTime, cliffTime, endTime, false, 0, 0, false);
        token.safeTransferFrom(msg.sender, address(this), totalAmount);
        emit StreamCreated(streamId, msg.sender, recipient, totalAmount, startTime, cliffTime, endTime);
    }

    function setSplitRule(uint256 streamId, address taxVault, uint16 taxBps, address savingsVault, uint16 savingsBps) external {
        Stream storage s = streams[streamId];
        require(msg.sender == s.recipient, "NOT_RECIPIENT");
        require(!s.canceled, "STREAM_CANCELED");
        require(uint256(taxBps) + uint256(savingsBps) <= MAX_BPS, "BPS_EXCEEDS_MAX");
        if (taxBps > 0) require(taxVault != address(0), "INVALID_TAX_VAULT");
        if (savingsBps > 0) require(savingsVault != address(0), "INVALID_SAVINGS_VAULT");

        splitRules[streamId] = SplitRule(taxVault, taxBps, savingsVault, savingsBps);
        emit SplitRuleUpdated(streamId, taxVault, taxBps, savingsVault, savingsBps);
    }

    function vestedAmount(uint256 streamId) public view returns (uint256) {
        Stream memory s = streams[streamId];
        if (s.totalAmount == 0) return 0;
        if (s.canceled) return s.withdrawn;

        uint64 currentTime = s.paused ? s.pausedAt : uint64(block.timestamp);
        if (currentTime <= s.startTime + s.totalPausedDuration) return 0;

        uint64 effectiveTime = currentTime - s.totalPausedDuration;
        if (effectiveTime < s.cliffTime) return 0;
        if (effectiveTime >= s.endTime) return s.totalAmount;

        return (s.totalAmount * (effectiveTime - s.startTime)) / (s.endTime - s.startTime);
    }

    function claimableAmount(uint256 streamId) public view returns (uint256) {
        Stream memory s = streams[streamId];
        uint256 vested = vestedAmount(streamId);
        return vested > s.withdrawn ? vested - s.withdrawn : 0;
    }

    function claim(uint256 streamId) external nonReentrant {
        Stream storage s = streams[streamId];
        require(msg.sender == s.recipient, "NOT_RECIPIENT");
        require(!s.canceled, "STREAM_CANCELED");

        uint256 amount = claimableAmount(streamId);
        require(amount > 0, "NOTHING_TO_CLAIM");

        s.withdrawn += amount;
        _payoutWithSplit(streamId, s.recipient, amount);
    }

    function pauseStream(uint256 streamId) external {
        Stream storage s = streams[streamId];
        require(msg.sender == s.employer, "NOT_EMPLOYER");
        require(!s.canceled, "STREAM_CANCELED");
        require(!s.paused, "ALREADY_PAUSED");

        s.paused = true;
        s.pausedAt = uint64(block.timestamp);
        emit StreamPaused(streamId, s.pausedAt);
    }

    function resumeStream(uint256 streamId) external {
        Stream storage s = streams[streamId];
        require(msg.sender == s.employer, "NOT_EMPLOYER");
        require(!s.canceled, "STREAM_CANCELED");
        require(s.paused, "NOT_PAUSED");

        s.totalPausedDuration += uint64(block.timestamp) - s.pausedAt;
        s.paused = false;
        s.pausedAt = 0;
        emit StreamResumed(streamId, uint64(block.timestamp), s.totalPausedDuration);
    }

    function cancelStream(uint256 streamId) external nonReentrant {
        Stream storage s = streams[streamId];
        require(msg.sender == s.employer, "NOT_EMPLOYER");
        require(!s.canceled, "ALREADY_CANCELED");

        uint256 vested = vestedAmount(streamId);
        uint256 claimable = vested > s.withdrawn ? vested - s.withdrawn : 0;
        uint256 refund = s.totalAmount - vested;

        s.canceled = true;
        s.withdrawn = vested;

        if (claimable > 0) _payoutWithSplit(streamId, s.recipient, claimable);
        if (refund > 0) token.safeTransfer(s.employer, refund);

        emit StreamCanceled(streamId, claimable, refund);
    }

    function _payoutWithSplit(uint256 streamId, address recipient, uint256 amount) internal {
        SplitRule memory rule = splitRules[streamId];
        uint256 taxAmount = (amount * rule.taxBps) / MAX_BPS;
        uint256 savingsAmount = (amount * rule.savingsBps) / MAX_BPS;
        uint256 netAmount = amount - taxAmount - savingsAmount;

        if (taxAmount > 0) token.safeTransfer(rule.taxVault, taxAmount);
        if (savingsAmount > 0) token.safeTransfer(rule.savingsVault, savingsAmount);
        if (netAmount > 0) token.safeTransfer(recipient, netAmount);

        emit StreamClaimed(streamId, amount, taxAmount, savingsAmount, netAmount);
    }
}
