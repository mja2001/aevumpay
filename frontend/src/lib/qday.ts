import { ethers } from "ethers";

export const AEVUM_CHAIN = {
  chainIdDec: 44005,
  chainIdHex: "0xabe5",
  chainName: "QDay Aevum Testnet",
  rpcUrl: "https://rpc-test.qday.info",
  explorerUrl: "https://explorer-test.qday.info",
  nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
};

export const VAULT_ADDRESS = "0x704DE6DBBB2563180c643e9280e49b8F9608127a";
export const TUSD8_ADDRESS = "0x456569838f1d43009A91ebA4263147Afd7233483";
export const TUSD8_DECIMALS = 6;

export const VAULT_ABI = [
  "function token() view returns (address)",
  "function nextStreamId() view returns (uint256)",
  "function MAX_BPS() view returns (uint16)",
  "function streams(uint256) view returns (address employer, address recipient, uint256 totalAmount, uint256 withdrawn, uint64 startTime, uint64 cliffTime, uint64 endTime, bool paused, uint64 pausedAt, uint64 totalPausedDuration, bool canceled)",
  "function splitRules(uint256) view returns (address taxVault, uint16 taxBps, address savingsVault, uint16 savingsBps)",
  "function vestedAmount(uint256 streamId) view returns (uint256)",
  "function claimableAmount(uint256 streamId) view returns (uint256)",
  "function createStream(address recipient, uint256 totalAmount, uint64 startTime, uint64 cliffTime, uint64 endTime) returns (uint256 streamId)",
  "function setSplitRule(uint256 streamId, address taxVault, uint16 taxBps, address savingsVault, uint16 savingsBps)",
  "function claim(uint256 streamId)",
  "function pauseStream(uint256 streamId)",
  "function resumeStream(uint256 streamId)",
  "function cancelStream(uint256 streamId)",
  "event StreamCreated(uint256 indexed streamId, address indexed employer, address indexed recipient, uint256 totalAmount, uint64 startTime, uint64 cliffTime, uint64 endTime)",
  "event SplitRuleUpdated(uint256 indexed streamId, address taxVault, uint16 taxBps, address savingsVault, uint16 savingsBps)",
  "event StreamClaimed(uint256 indexed streamId, uint256 totalClaimed, uint256 taxAmount, uint256 savingsAmount, uint256 netAmount)",
];

export const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
];

export function getReadProvider() {
  return new ethers.JsonRpcProvider(AEVUM_CHAIN.rpcUrl);
}

export async function waitForReceipt(txHash: string) {
  const provider = getReadProvider();
  for (let i = 0; i < 40; i++) {
    const receipt = await provider.send("eth_getTransactionReceipt", [txHash]);
    if (receipt) {
      if (receipt.status !== "0x1") {
        throw new Error("Transaction reverted on-chain.");
      }
      return receipt;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("Timed out waiting for confirmation.");
}

export function shortAddr(addr: string) {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function fmtUsd(val: bigint, decimals = TUSD8_DECIMALS) {
  const num = Number(ethers.formatUnits(val, decimals));
  return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}
