import { ethers } from "hardhat";
import { expect } from "chai";
import { MocCARC20 } from "../../typechain";
import { pEth, timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20With0TPs } from "./fixture";

timedDescribe("Feature: MocCARC20 rejects coinbase transfers", function () {
  let mocImpl: MocCARC20;

  describe("GIVEN a MocCARC20 implementation deployed", function () {
    beforeEach(async function () {
      ({ mocImpl } = await fixturedDeployedMocRC20With0TPs());
    });
    describe("WHEN coinbase is sent to the contract", () => {
      it("THEN it fails", async () => {
        const [deployer] = await ethers.getSigners();
        await expect(
          deployer.sendTransaction({
            to: mocImpl.address,
            value: pEth(100),
          }),
        ).to.be.reverted;
      });
    });
  });
});
