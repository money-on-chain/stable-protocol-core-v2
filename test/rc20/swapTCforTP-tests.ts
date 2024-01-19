import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { swapTCforTPBehavior } from "../behaviors/swapTCforTP.behavior";
import { swapTCforTPQueueBehavior } from "../behaviors/queue/swapTCforTPQueue.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithQueue, fixturedDeployedMocRC20DefaultWithoutQueue } from "./fixture";

timedDescribe("Feature: MocCARC20 swap TC for TP", function () {
  describe("GIVEN a MocCARC20 implementation deployed with mocQueueMock", function () {
    async function setup() {
      const mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithQueue);
      const mocFunctions = await mocFunctionsRC20(mocContracts);
      return { mocContracts, mocFunctions };
    }
    swapTCforTPBehavior(setup);
  });
  describe("GIVEN a MocCARC20 implementation deployed behind MocQueue", function () {
    async function setup() {
      const mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithoutQueue);
      const mocFunctions = await mocFunctionsRC20(mocContracts);
      return { mocFunctions, mocContracts };
    }
    swapTCforTPQueueBehavior(setup);
  });
});
