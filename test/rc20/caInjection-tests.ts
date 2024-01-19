import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { caInjectionBehavior } from "../behaviors/caInjection.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithoutQueue } from "./fixture";

timedDescribe("Feature: MocCARC20 allows for collateral injection", function () {
  describe("GIVEN a MocCARC20 implementation deployed", function () {
    before(async function () {
      this.mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithoutQueue);
      this.mocFunctions = await mocFunctionsRC20(this.mocContracts);
    });
    caInjectionBehavior();
  });
});
