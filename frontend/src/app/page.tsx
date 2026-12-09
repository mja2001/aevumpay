"use client";

import { useEffect, useState, useCallback } from "react";
import { ethers } from "ethers";
import {
  Wallet,
  ShieldCheck,
  Split,
  Send,
  Pause,
  Play,
  XCircle,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react";
import {
  AEVUM_CHAIN,
  VAULT_ADDRESS,
  TUSD8_ADDRESS,
  TUSD8_DECIMALS,
  VAULT_ABI,
  ERC20_ABI,
  getReadProvider,
  waitForReceipt,
  shortAddr,
  fmtUsd,
} from "@/lib/qday";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
  }
}

interface StreamItem {
  id: number;
  employer: string;
  recipient: string;
  totalAmount: bigint;
  withdrawn: bigint;
  startTime: number;
  cliffTime: number;
  endTime: number;
  paused: boolean;
  pausedAt: number;
  totalPausedDuration: number;
  canceled: boolean;
  claimableOnChain: bigint;
  taxVault: string;
  taxBps: number;
  savingsVault: string;
  savingsBps: number;
}

export default function Home() {
  const [account, setAccount] = useState<string>("");
  const [tqdayBal, setTqdayBal] = useState<string>("0.00");
  const [tusd8Bal, setTusd8Bal] = useState<string>("0.00");
  const [streams, setStreams] = useState<StreamItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));
  const [status, setStatus] = useState<{ type: "info" | "ok" | "err"; text: string; tx?: string } | null>(null);

  // Create Stream Form
  const [recipient, setRecipient] = useState<string>("");
  const [amount, setAmount] = useState<string>("1.0");
  const [durationSec, setDurationSec] = useState<number>(120);
  const [cliffSec, setCliffSec] = useState<number>(0);

  // Split Rule Editor state per stream
  const [editingId, setEditingId] = useState<number | null>(null);
  const [taxVault, setTaxVault] = useState<string>("0x000000000000000000000000000000000000dEaD");
  const [taxPct, setTaxPct] = useState<number>(20);
  const [savingsVault, setSavingsVault] = useState<string>("0x000000000000000000000000000000000000bEEF");
  const [savingsPct, setSavingsPct] = useState<number>(10);

  useEffect(() => {
    const timer = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadOnChainData = useCallback(async (userAddr?: string) => {
    try {
      const provider = getReadProvider();
      const vault = new ethers.Contract(VAULT_ADDRESS, VAULT_ABI, provider);
      const token = new ethers.Contract(TUSD8_ADDRESS, ERC20_ABI, provider);

      const activeAddr = userAddr ?? account;
      if (activeAddr) {
        const [qBal, uBal] = await Promise.all([
          provider.getBalance(activeAddr),
          token.balanceOf(activeAddr),
        ]);
        setTqdayBal(Number(ethers.formatEther(qBal)).toFixed(4));
        setTusd8Bal(fmtUsd(uBal));
      }

      const nextId = Number(await vault.nextStreamId());
      const loaded: StreamItem[] = [];
      for (let id = 1; id <= nextId; id++) {
        try {
          const s = await vault.streams(id);
          if (!s.employer || s.employer === ethers.ZeroAddress) continue;
          const [rule, claimable] = await Promise.all([
            vault.splitRules(id),
            vault.claimableAmount(id),
          ]);
          loaded.push({
            id,
            employer: s.employer,
            recipient: s.recipient,
            totalAmount: s.totalAmount,
            withdrawn: s.withdrawn,
            startTime: Number(s.startTime),
            cliffTime: Number(s.cliffTime),
            endTime: Number(s.endTime),
            paused: s.paused,
            pausedAt: Number(s.pausedAt),
            totalPausedDuration: Number(s.totalPausedDuration),
            canceled: s.canceled,
            claimableOnChain: claimable,
            taxVault: rule.taxVault,
            taxBps: Number(rule.taxBps),
            savingsVault: rule.savingsVault,
            savingsBps: Number(rule.savingsBps),
          });
        } catch {
          // skip uninitialized slot
        }
      }
      setStreams(loaded.reverse());
    } catch (err) {
      console.error("Load error:", err);
    }
  }, [account]);

  useEffect(() => {
    loadOnChainData();
  }, [loadOnChainData]);

  async function ensureAevumNetwork() {
    if (!window.ethereum) throw new Error("MetaMask not detected. Please install or enable MetaMask.");
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: AEVUM_CHAIN.chainIdHex }],
      });
    } catch (e: unknown) {
      const err = e as { code?: number };
      if (err?.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: AEVUM_CHAIN.chainIdHex,
              chainName: AEVUM_CHAIN.chainName,
              rpcUrls: [AEVUM_CHAIN.rpcUrl],
              blockExplorerUrls: [AEVUM_CHAIN.explorerUrl],
              nativeCurrency: AEVUM_CHAIN.nativeCurrency,
            },
          ],
        });
      } else {
        throw e;
      }
    }
  }

  async function connectWallet() {
    try {
      setStatus({ type: "info", text: "Connecting MetaMask & switching to QDay Aevum..." });
      await ensureAevumNetwork();
      const provider = new ethers.BrowserProvider(window.ethereum!);
      const accounts = (await provider.send("eth_requestAccounts", [])) as string[];
      if (accounts[0]) {
        setAccount(accounts[0]);
        if (!recipient) setRecipient(accounts[0]);
        await loadOnChainData(accounts[0]);
        setStatus({ type: "ok", text: `Connected to QDay Aevum as ${shortAddr(accounts[0])}` });
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to connect wallet";
      setStatus({ type: "err", text: msg });
    }
  }

  async function getSignerContracts() {
    await ensureAevumNetwork();
    const provider = new ethers.BrowserProvider(window.ethereum!);
    const signer = await provider.getSigner();
    return {
      signer,
      vault: new ethers.Contract(VAULT_ADDRESS, VAULT_ABI, signer),
      token: new ethers.Contract(TUSD8_ADDRESS, ERC20_ABI, signer),
    };
  }

  async function handleCreateStream(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return setStatus({ type: "err", text: "Connect your wallet first." });
    if (!ethers.isAddress(recipient)) return setStatus({ type: "err", text: "Invalid recipient address." });

    setLoading(true);
    try {
      const parsedAmount = ethers.parseUnits(amount, TUSD8_DECIMALS);
      const { vault, token } = await getSignerContracts();

      const allowance: bigint = await token.allowance(account, VAULT_ADDRESS);
      if (allowance < parsedAmount) {
        setStatus({ type: "info", text: `Step 1/2: Approving ${amount} tUSD8 for PayrollSplitVault...` });
        const appTx = await token.approve(VAULT_ADDRESS, parsedAmount);
        await waitForReceipt(appTx.hash);
      }

      const block = await getReadProvider().getBlock("latest");
      const chainNow = block ? Number(block.timestamp) : Math.floor(Date.now() / 1000);
      const startTime = chainNow + 10;
      const cliffTime = startTime + cliffSec;
      const endTime = startTime + durationSec;

      setStatus({ type: "info", text: "Step 2/2: Creating payroll stream on QDay Aevum..." });
      const tx = await vault.createStream(recipient, parsedAmount, startTime, cliffTime, endTime);
      await waitForReceipt(tx.hash);

      setStatus({ type: "ok", text: `Stream created for ${amount} tUSD8!`, tx: tx.hash });
      await loadOnChainData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Stream creation failed";
      setStatus({ type: "err", text: msg.slice(0, 180) });
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSplitRule(streamId: number) {
    if (taxPct + savingsPct > 90) {
      return setStatus({ type: "err", text: "Combined Tax + Savings cannot exceed 90%." });
    }
    if ((taxPct > 0 && !ethers.isAddress(taxVault)) || (savingsPct > 0 && !ethers.isAddress(savingsVault))) {
      return setStatus({ type: "err", text: "Enter valid vault addresses." });
    }
    setLoading(true);
    try {
      const { vault } = await getSignerContracts();
      setStatus({ type: "info", text: `Updating 3-way split rule for Stream #${streamId}...` });
      const tx = await vault.setSplitRule(
        streamId,
        taxPct > 0 ? taxVault : ethers.ZeroAddress,
        taxPct * 100,
        savingsPct > 0 ? savingsVault : ethers.ZeroAddress,
        savingsPct * 100
      );
      await waitForReceipt(tx.hash);
      setEditingId(null);
      setStatus({ type: "ok", text: `3-Way Split Rule saved for Stream #${streamId}!`, tx: tx.hash });
      await loadOnChainData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save split rule";
      setStatus({ type: "err", text: msg.slice(0, 180) });
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(streamId: number, action: "claim" | "pause" | "resume" | "cancel") {
    setLoading(true);
    try {
      const { vault } = await getSignerContracts();
      setStatus({ type: "info", text: `Executing ${action} on Stream #${streamId}...` });
      let tx;
      if (action === "claim") tx = await vault.claim(streamId);
      else if (action === "pause") tx = await vault.pauseStream(streamId);
      else if (action === "resume") tx = await vault.resumeStream(streamId);
      else tx = await vault.cancelStream(streamId);

      await waitForReceipt(tx.hash);
      setStatus({
        type: "ok",
        text:
          action === "claim"
            ? `Atomic 3-way payout claimed on Stream #${streamId}!`
            : `Stream #${streamId} ${action}d successfully.`,
        tx: tx.hash,
      });
      await loadOnChainData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Failed to ${action}`;
      setStatus({ type: "err", text: msg.slice(0, 180) });
    } finally {
      setLoading(false);
    }
  }

  function estimateLiveClaimable(s: StreamItem): bigint {
    if (s.canceled) return BigInt(0);
    const effectiveNow = s.paused ? s.pausedAt : nowSec;
    const adjustedNow = effectiveNow - s.totalPausedDuration;
    if (adjustedNow < s.cliffTime || adjustedNow <= s.startTime) return s.claimableOnChain;
    if (adjustedNow >= s.endTime) {
      return s.totalAmount > s.withdrawn ? s.totalAmount - s.withdrawn : BigInt(0);
    }
    const elapsed = BigInt(adjustedNow - s.startTime);
    const duration = BigInt(Math.max(1, s.endTime - s.startTime));
    const vested = (s.totalAmount * elapsed) / duration;
    const live = vested > s.withdrawn ? vested - s.withdrawn : BigInt(0);
    return live > s.claimableOnChain ? live : s.claimableOnChain;
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-cyan-500/20 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            QDay Aevum Testnet Â· Chain ID 44005 Â· Settlement: tUSD8
          </div>
          <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-cyan-300 via-blue-400 to-purple-400 bg-clip-text text-transparent">
            QStream Vault
          </h1>
          <p className="text-sm text-slate-400">
            Programmable real-time payroll streaming with atomic 3-way Tax, Savings, and Net payout routing.
          </p>
        </div>

        <div className="flex items-center gap-3"><a href="/landing" className="text-sm text-slate-400 hover:text-cyan-300">About</a><button onClick={() => loadOnChainData()}
            className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-700 hover:border-cyan-500/50 text-slate-300 transition"
            title="Refresh on-chain state"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={connectWallet}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-semibold text-sm shadow-lg shadow-cyan-500/20 transition"
          >
            <Wallet className="w-4 h-4" />
            {account ? shortAddr(account) : "Connect MetaMask"}
          </button>
        </div>
      </header>

      {/* Metrics Bar */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Your tUSD8 Balance</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">{tusd8Bal} tUSD8</div>
          <a
            href={`${AEVUM_CHAIN.explorerUrl}/address/${TUSD8_ADDRESS}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-cyan-400 mt-1"
          >
            Token: {shortAddr(TUSD8_ADDRESS)} <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Gas Balance</div>
          <div className="text-2xl font-bold text-slate-100 mt-1">{tqdayBal} tQDAY</div>
          <div className="text-xs text-slate-500 mt-1">QDay Aevum L2</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Active On-Chain Streams</div>
          <div className="text-2xl font-bold text-purple-300 mt-1">{streams.length}</div>
          <div className="text-xs text-slate-500 mt-1">Linear per-second vesting</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="text-xs text-slate-400">Vault Contract</div>
          <div className="text-sm font-mono text-blue-300 mt-2">{shortAddr(VAULT_ADDRESS)}</div>
          <a
            href={`${AEVUM_CHAIN.explorerUrl}/address/${VAULT_ADDRESS}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:underline mt-1"
          >
            View on QDay Explorer <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </section>

      {/* Status Toast */}
      {status && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-4 text-sm ${
            status.type === "ok"
              ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-200"
              : status.type === "err"
              ? "bg-rose-950/50 border-rose-500/40 text-rose-200"
              : "bg-cyan-950/50 border-cyan-500/40 text-cyan-200"
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{status.text}</span>
          </div>
          {status.tx && (
            <a
              href={`${AEVUM_CHAIN.explorerUrl}/tx/${status.tx}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs underline shrink-0"
            >
              View Tx <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Employer Panel: Create Stream */}
        <section className="lg:col-span-4 p-6 rounded-2xl bg-slate-900/80 border border-cyan-500/20 space-y-5 h-fit">
          <div className="flex items-center gap-2">
            <Send className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-semibold">Employer: Create Stream</h2>
          </div>

          <form onSubmit={handleCreateStream} className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-slate-400">Contractor Wallet</label>
                {account && (
                  <button
                    type="button"
                    onClick={() => setRecipient(account)}
                    className="text-xs text-cyan-400 hover:underline"
                  >
                    Use my address (demo)
                  </button>
                )}
              </div>
              <input
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="0x..."
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 outline-none text-sm font-mono"
                required
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Total Payroll Amount (tUSD8)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 outline-none text-sm"
                required
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Stream Duration</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "2 Min (Demo)", sec: 120 },
                  { label: "10 Min", sec: 600 },
                  { label: "30 Days", sec: 2592000 },
                ].map((opt) => (
                  <button
                    key={opt.sec}
                    type="button"
                    onClick={() => setDurationSec(opt.sec)}
                    className={`py-2 px-2 rounded-lg text-xs font-medium border transition ${
                      durationSec === opt.sec
                        ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Cliff Delay (seconds)</label>
              <input
                type="number"
                min="0"
                value={cliffSec}
                onChange={(e) => setCliffSec(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 outline-none text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 disabled:opacity-50 text-slate-950 font-semibold text-sm transition"
            >
              {loading ? "Processing on QDay..." : "Approve & Launch Stream"}
            </button>
          </form>
        </section>

        {/* Live Streams & Atomic 3-Way Auto-Split Panel */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Split className="w-5 h-5 text-purple-400" />
              <h2 className="text-lg font-semibold">Live Streams & Atomic 3-Way Auto-Split</h2>
            </div>
            <span className="text-xs text-slate-400">Real-time per-second accrual</span>
          </div>

          {streams.length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-900/50 border border-dashed border-slate-700 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-cyan-400 mx-auto" />
              <p className="text-slate-300 font-medium">No payroll streams yet</p>
              <p className="text-xs text-slate-500">
                Connect MetaMask and launch a 2-minute demo stream on the left to test atomic 3-way splits.
              </p>
            </div>
          ) : (
            streams.map((s) => {
              const liveClaimable = estimateLiveClaimable(s);
              const totalNum = Number(ethers.formatUnits(s.totalAmount, TUSD8_DECIMALS));
              const withdrawnNum = Number(ethers.formatUnits(s.withdrawn, TUSD8_DECIMALS));
              const claimableNum = Number(ethers.formatUnits(liveClaimable, TUSD8_DECIMALS));
              const progressPct = totalNum > 0 ? Math.min(100, ((withdrawnNum + claimableNum) / totalNum) * 100) : 0;

              const taxShare = s.taxBps / 100;
              const savShare = s.savingsBps / 100;
              const netShare = Math.max(0, 100 - taxShare - savShare);

              const isEmployer = account && account.toLowerCase() === s.employer.toLowerCase();
              const isRecipient = account && account.toLowerCase() === s.recipient.toLowerCase();

              return (
                <div
                  key={s.id}
                  className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/30 transition space-y-4"
                >
                  {/* Card Top */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 font-mono text-xs font-bold">
                        Stream #{s.id}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                          s.canceled
                            ? "bg-rose-500/15 text-rose-300"
                            : s.paused
                            ? "bg-amber-500/15 text-amber-300"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {s.canceled ? "Canceled" : s.paused ? "Paused" : "Streaming Live"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      {shortAddr(s.employer)} â†’ {shortAddr(s.recipient)}
                    </div>
                  </div>

                  {/* Numbers + Progress */}
                  <div className="grid grid-cols-3 gap-3 bg-slate-950/70 p-3.5 rounded-xl border border-slate-800/80">
                    <div>
                      <div className="text-[11px] text-slate-400">Total Stream</div>
                      <div className="text-base font-bold text-slate-100">{fmtUsd(s.totalAmount)} tUSD8</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Already Withdrawn</div>
                      <div className="text-base font-bold text-slate-300">{fmtUsd(s.withdrawn)} tUSD8</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-cyan-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Live Claimable
                      </div>
                      <div className="text-base font-bold text-cyan-300 font-mono">
                        {fmtUsd(liveClaimable)} tUSD8
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-500 transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Vested: {progressPct.toFixed(1)}%</span>
                      <span>Ends: {new Date(s.endTime * 1000).toLocaleTimeString()}</span>
                    </div>
                  </div>

                  {/* Active Split Rule Bar */}
                  <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">Atomic 3-Way Payout Rule</span>
                      {isRecipient && !s.canceled && (
                        <button
                          onClick={() => {
                            if (editingId === s.id) {
                              setEditingId(null);
                            } else {
                              setEditingId(s.id);
                              setTaxPct(s.taxBps ? s.taxBps / 100 : 20);
                              setSavingsPct(s.savingsBps ? s.savingsBps / 100 : 10);
                              if (s.taxVault !== ethers.ZeroAddress) setTaxVault(s.taxVault);
                              if (s.savingsVault !== ethers.ZeroAddress) setSavingsVault(s.savingsVault);
                            }
                          }}
                          className="text-cyan-400 hover:underline"
                        >
                          {editingId === s.id ? "Close Editor" : "Configure Split Rule"}
                        </button>
                      )}
                    </div>

                    <div className="flex h-2.5 rounded-full overflow-hidden bg-slate-800">
                      {taxShare > 0 && <div className="bg-amber-400" style={{ width: `${taxShare}%` }} />}
                      {savShare > 0 && <div className="bg-purple-400" style={{ width: `${savShare}%` }} />}
                      <div className="bg-cyan-400" style={{ width: `${netShare}%` }} />
                    </div>

                    <div className="flex flex-wrap gap-4 text-[11px] text-slate-400">
                      <span>
                        <strong className="text-amber-300">Tax {taxShare}%</strong>{" "}
                        ({taxShare > 0 ? shortAddr(s.taxVault) : "Off"})
                      </span>
                      <span>
                        <strong className="text-purple-300">Savings {savShare}%</strong>{" "}
                        ({savShare > 0 ? shortAddr(s.savingsVault) : "Off"})
                      </span>
                      <span>
                        <strong className="text-cyan-300">Contractor Net {netShare}%</strong>
                      </span>
                    </div>

                    {editingId === s.id && (
                      <div className="pt-3 mt-2 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] text-amber-300">Tax Vault Address & %</label>
                          <input
                            value={taxVault}
                            onChange={(e) => setTaxVault(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono"
                          />
                          <input
                            type="number"
                            min={0}
                            max={80}
                            value={taxPct}
                            onChange={(e) => setTaxPct(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-purple-300">Savings Vault Address & %</label>
                          <input
                            value={savingsVault}
                            onChange={(e) => setSavingsVault(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono"
                          />
                          <input
                            type="number"
                            min={0}
                            max={80}
                            value={savingsPct}
                            onChange={(e) => setSavingsPct(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs"
                          />
                        </div>
                        <button
                          onClick={() => handleSaveSplitRule(s.id)}
                          disabled={loading}
                          className="md:col-span-2 py-2 rounded-lg bg-purple-500 hover:bg-purple-400 text-slate-950 font-semibold text-xs transition"
                        >
                          Save On-Chain Split Rule (Tax {taxPct}% / Savings {savingsPct}% / Net {Math.max(0, 100 - taxPct - savingsPct)}%)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  {!s.canceled && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isRecipient && (
                        <button
                          onClick={() => handleAction(s.id, "claim")}
                          disabled={loading || liveClaimable === BigInt(0)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-semibold text-xs transition"
                        >
                          <Split className="w-3.5 h-3.5" />
                          Claim & Auto-Split ({fmtUsd(liveClaimable)} tUSD8)
                        </button>
                      )}
                      {isEmployer && !s.paused && (
                        <button
                          onClick={() => handleAction(s.id, "pause")}
                          disabled={loading}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 text-xs font-medium"
                        >
                          <Pause className="w-3.5 h-3.5" /> Pause
                        </button>
                      )}
                      {isEmployer && s.paused && (
                        <button
                          onClick={() => handleAction(s.id, "resume")}
                          disabled={loading}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 text-xs font-medium"
                        >
                          <Play className="w-3.5 h-3.5" /> Resume
                        </button>
                      )}
                      {isEmployer && (
                        <button
                          onClick={() => handleAction(s.id, "cancel")}
                          disabled={loading}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25 text-xs font-medium"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Cancel
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </main>
  );
}

