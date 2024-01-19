import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { feeTokenBehavior } from "../behaviors/queue/feeToken.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixtureDeployedMocCoinbaseDefaultWithoutQueue } from "./fixture";

timedDescribe("Feature: MocCoinbase Fee Token", function () {
  describe("GIVEN a MocCoinbase implementation deployed", function () {
    beforeEach(async function () {
      this.mocContracts = await loadFixture(fixtureDeployedMocCoinbaseDefaultWithoutQueue);
      this.mocFunctions = await mocFunctionsCoinbase(this.mocContracts);
    });
    feeTokenBehavior();
  });
});
