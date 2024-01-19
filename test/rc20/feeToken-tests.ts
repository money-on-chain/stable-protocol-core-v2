import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { feeTokenBehavior } from "../behaviors/queue/feeToken.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithoutQueue } from "./fixture";

timedDescribe("Feature: MocCARC20 Fee Token", function () {
  describe("GIVEN a MocCARC20 implementation deployed", function () {
    beforeEach(async function () {
      this.mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithoutQueue);
      this.mocFunctions = await mocFunctionsRC20(this.mocContracts);
    });
    feeTokenBehavior();
  });
});
