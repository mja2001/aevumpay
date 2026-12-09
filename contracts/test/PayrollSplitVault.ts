import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("PayrollSplitVault", function () {
  it("streams tUSD8 and performs an atomic 3-way split on claim", async function () {
    const [employer, contractor, taxVault, savingsVault] = await ethers.getSigners();

    const MockTUSD8 = await ethers.getContractFactory("MockTUSD8");
    const token = await MockTUSD8.deploy();

    const Vault = await ethers.getContractFactory("PayrollSplitVault");
    const vault = await Vault.deploy(await token.getAddress());

    const amount = ethers.parseEther("1000");
    await token.approve(await vault.getAddress(), amount);

    const start = await time.latest();
    const end = start + 1000;

    await vault.createStream(contractor.address, amount, start, start, end);
    await vault.connect(contractor).setSplitRule(1, taxVault.address, 2000, savingsVault.address, 1000);

    await time.increaseTo(start + 500);
    await vault.connect(contractor).claim(1);

    expect(await token.balanceOf(taxVault.address)).to.be.closeTo(ethers.parseEther("100"), ethers.parseEther("1"));
    expect(await token.balanceOf(savingsVault.address)).to.be.closeTo(ethers.parseEther("50"), ethers.parseEther("1"));
    expect(await token.balanceOf(contractor.address)).to.be.closeTo(ethers.parseEther("350"), ethers.parseEther("1"));
  });
});
