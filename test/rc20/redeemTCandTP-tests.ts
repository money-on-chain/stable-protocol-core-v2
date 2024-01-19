import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { redeemTCandTPBehavior } from "../behaviors/redeemTCandTP.behavior";
import { redeemTCandTPQueueBehavior } from "../behaviors/queue/redeemTCandTPQueue.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithQueue, fixturedDeployedMocRC20DefaultWithoutQueue } from "./fixture";

timedDescribe("Feature: MocCARC20 redeem TC and TP", function () {
  describe("GIVEN a MocCARC20 implementation deployed with mocQueueMock", function () {
    async function setup() {
      const mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithQueue);
      const mocFunctions = await mocFunctionsRC20(mocContracts);
      return { mocContracts, mocFunctions };
    }
    redeemTCandTPBehavior(setup);
  });

  describe("GIVEN a MocCARC20 implementation deployed behind MocQueue", function () {
    beforeEach(async function () {
      this.mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithoutQueue);
      this.mocFunctions = await mocFunctionsRC20(this.mocContracts);
    });

    redeemTCandTPQueueBehavior();
  });
});
