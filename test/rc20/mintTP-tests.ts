import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { mintTPBehavior } from "../behaviors/mintTP.behavior";
import { mintTPQueueBehavior } from "../behaviors/queue/mintTPQueue.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithQueue, fixturedDeployedMocRC20DefaultWithoutQueue } from "./fixture";

timedDescribe("Feature: MocCARC20 mint TP", function () {
  describe("GIVEN a MocCARC20 implementation deployed", function () {
    const setup = async function () {
      const mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithQueue);
      const mocFunctions = await mocFunctionsRC20(mocContracts);
      return { mocContracts, mocFunctions };
    };
    mintTPBehavior(setup);
  });

  describe("GIVEN a MocCARC20 implementation deployed behind MocQueue", function () {
    beforeEach(async function () {
      this.mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithoutQueue);
      this.mocFunctions = await mocFunctionsRC20(this.mocContracts);
    });
    mintTPQueueBehavior();
  });
});
