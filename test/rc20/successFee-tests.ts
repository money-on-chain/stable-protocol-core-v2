import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { successFeeBehavior } from "../behaviors/successFee.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithQueue } from "./fixture";

timedDescribe("Feature: MocCR20 success fee distribution", function () {
  describe("GIVEN a MocCR20 implementation deployed with mocQueueMock", function () {
    async function setup() {
      const mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithQueue);
      const mocFunctions = await mocFunctionsRC20(mocContracts);
      return { mocContracts, mocFunctions };
    }
    successFeeBehavior(setup);
  });
});
