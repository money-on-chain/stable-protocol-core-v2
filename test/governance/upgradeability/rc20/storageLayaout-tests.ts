import { ethers, upgrades } from "hardhat";
import { Contract } from "ethers";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { fixturedDeployedMocRC20DefaultWithoutQueue } from "../../../rc20/fixture";
import { timedDescribe } from "../../../helpers/utils";

timedDescribe("Feature: Check MocCARC20 storage layout compatibility using openzeppelin hardhat upgrade ", () => {
  let mocProxy: Contract;
  describe("GIVEN a MocCARC20 Proxy is deployed", () => {
    before(async () => {
      ({ mocImpl: mocProxy } = await loadFixture(fixturedDeployedMocRC20DefaultWithoutQueue));
    });
    describe("WHEN it is upgraded to a new implementation", () => {
      it("THEN it succeeds as it is consistent with the previous storage", async () => {
        const mocRC20Factory = await ethers.getContractFactory("MocCARC20");
        const mocRC20MockFactory = await ethers.getContractFactory("MocCARC20Mock");
        // forces the import of an existing proxy to be used with this plugin
        await upgrades.forceImport(mocProxy.address, mocRC20Factory);
        await upgrades.upgradeProxy(mocProxy.address, mocRC20MockFactory);
      });
    });
    describe("WHEN check storage layout compatibility between MocCore and MocCoreExpansion", () => {
      // this test will fail if new storage variables are declare in MocCore.sol or MocCoreExtension.sol
      it("THEN it succeeds as there is not storage collision", async () => {
        const mocRC20Factory = await ethers.getContractFactory("MocCARC20");
        const mocCoreExpansionFactory = await ethers.getContractFactory("MocCoreExpansion");
        await upgrades.validateUpgrade(mocCoreExpansionFactory, mocRC20Factory, {
          // we allow delegatecall to use MocCoreExpansion
          unsafeAllow: ["delegatecall"],
        });
      });
    });
  });
});
