import { ethers } from "hardhat";

async function main() {
  const provider = ethers.provider;
  const pk = process.env.PRIVATE_KEY;
  if (!pk) throw new Error("Missing PRIVATE_KEY in .env");

  const wallet = new ethers.Wallet(pk, provider);
  const addr = wallet.address;
  const bal = await provider.getBalance(addr);
  const nonce = await provider.getTransactionCount(addr, "latest");

  console.log("Deployer:", addr);
  console.log("Balance:", ethers.formatEther(bal), "tQDAY");
  console.log("Confirmed Nonce:", nonce);

  for (let n = nonce - 1; n >= 0; n--) {
    const candidate = ethers.getCreateAddress({ from: addr, nonce: n });
    const code = await provider.getCode(candidate);
    if (code && code !== "0x") {
      console.log("\nSUCCESS! PayrollSplitVault is ALREADY deployed!");
      console.log("Contract Address:", candidate);
      console.log("Explorer:", `https://explorer-test.qday.info/address/${candidate}`);
      return;
    }
  }

  const tusd8 = process.env.TUSD8_ADDRESS || "0x456569838f1d43009A91ebA4263147Afd7233483";
  console.log("Not deployed yet. Deploying PayrollSplitVault with tUSD8:", tusd8);

  const Vault = await ethers.getContractFactory("PayrollSplitVault", wallet);
  const deployTx = await Vault.getDeployTransaction(tusd8);
  const populated = await wallet.populateTransaction(deployTx);
  const signed = await wallet.signTransaction(populated);
  const txHash: string = await provider.send("eth_sendRawTransaction", [signed]);
  console.log("Tx Hash:", txHash);

  for (let i = 0; i < 30; i++) {
    const receipt = await provider.send("eth_getTransactionReceipt", [txHash]);
    if (receipt) {
      if (receipt.status !== "0x1") {
        throw new Error("Transaction reverted on-chain: " + JSON.stringify(receipt));
      }
      const deployed = receipt.contractAddress || ethers.getCreateAddress({ from: addr, nonce: Number(populated.nonce) });
      console.log("\nSUCCESS! PayrollSplitVault deployed!");
      console.log("Contract Address:", deployed);
      console.log("Explorer:", `https://explorer-test.qday.info/address/${deployed}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Timed out waiting for receipt for tx: " + txHash);
}

main().catch((err) => {
  console.error("ERROR:", err?.shortMessage || err?.message || err);
  if (err?.info?.error) console.error("RPC ERROR:", err.info.error);
  process.exit(1);
});
