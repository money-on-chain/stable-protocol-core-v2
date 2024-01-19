import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { shouldBehaveLikeLiquidable } from "../behaviors/liquidation.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20With2TPs } from "./fixture";

timedDescribe("Feature: MocCARC20D Liquidation", function () {
  describe("GIVEN a MocCARC20 implementation deployed with two Pegs", function () {
    beforeEach(async function () {
      this.mocContracts = await fixturedDeployedMocRC20With2TPs();
      this.mocFunctions = await mocFunctionsRC20(this.mocContracts);
    });
    shouldBehaveLikeLiquidable();
  });
});
