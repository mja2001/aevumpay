# QStream Vault (AevumPay)

Programmable real-time payroll streaming with atomic 3-way Tax, Savings, and Net payout routing on **QDay Aevum Testnet**.

## Live Deployment (QDay Aevum Testnet)

- **Network:** QDay Aevum Testnet (Chain ID: `44005`)
- **RPC URL:** `https://rpc-test.qday.info`
- **Settlement Token (`tUSD8`, 6 decimals):** `0x456569838f1d43009A91ebA4263147Afd7233483`
- **PayrollSplitVault Contract:** `0x704DE6DBBB2563180c643e9280e49b8F9608127a`
- **Explorer:** https://explorer-test.qday.info/address/0x704DE6DBBB2563180c643e9280e49b8F9608127a

## Key Features

- **Linear Per-Second Payroll Streaming:** Employers fund `tUSD8` streams with configurable start time, cliff, and duration (`createStream`).
- **Atomic 3-Way Auto-Split:** Recipients configure on-chain basis-point rules (`setSplitRule`) to automatically split every `claim()` into Tax Vault, Savings Vault, and Contractor Net in a single transaction.
- **Stream Lifecycle Controls:** Employers can `pauseStream`, `resumeStream`, or `cancelStream` with automatic pro-rata settlement.
- **Security:** Solidity 0.8.24, OpenZeppelin `SafeERC20`, and `ReentrancyGuard`.

## Project Structure

- `contracts/` - Hardhat TypeScript project (`PayrollSplitVault.sol`, unit tests, Aevum deploy script)
- `frontend/` - Next.js 14 + Tailwind CSS + Ethers.js v6 dashboard wired to QDay Aevum

## Quick Start

### Contracts

    cd contracts
    npm install --legacy-peer-deps
    npx hardhat test

### Frontend

    cd frontend
    npm install
    npm run dev

Open `http://localhost:3000` and connect MetaMask (the app prompts to add/switch to QDay Aevum automatically).
