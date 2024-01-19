import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { successFeeBehavior } from "../behaviors/successFee.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixtureDeployedMocCoinbaseDefaultWithQueue } from "./fixture";

timedDescribe("Feature: MocCoinbase success fee distribution", function () {
  describe("GIVEN a MocCoinbase implementation deployed with mocQueueMock", function () {
    async function setup() {
      const mocContracts = await loadFixture(fixtureDeployedMocCoinbaseDefaultWithQueue);
      const mocFunctions = await mocFunctionsCoinbase(mocContracts);
      return { mocContracts, mocFunctions };
    }
    successFeeBehavior(setup);
  });
});
