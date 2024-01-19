import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { swapTPforTPBehavior } from "../behaviors/swapTPforTP.behavior";
import { swapTPforTPQueueBehavior } from "../behaviors/queue/swapTPforTPQueue.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithQueue, fixturedDeployedMocRC20DefaultWithoutQueue } from "./fixture";

timedDescribe("Feature: MocCARC20 swap TP for TP", function () {
  describe("GIVEN a MocCARC20 implementation deployed with mocQueueMock", function () {
    const setup = async () => {
      const mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithQueue);
      const mocFunctions = await mocFunctionsRC20(mocContracts);
      return { mocFunctions, mocContracts };
    };
    swapTPforTPBehavior(setup);
  });
  describe("GIVEN a MocCARC20 implementation deployed behind MocQueue", function () {
    const setup = async () => {
      const mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithoutQueue);
      const mocFunctions = await mocFunctionsRC20(mocContracts);
      return { mocFunctions, mocContracts };
    };
    swapTPforTPQueueBehavior(setup);
  });
});
