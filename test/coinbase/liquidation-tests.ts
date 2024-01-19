import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { shouldBehaveLikeLiquidable } from "../behaviors/liquidation.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixtureDeployedMocCoinbaseWith2TPs } from "./fixture";

timedDescribe("Feature: MocCoinbase Liquidation", function () {
  describe("GIVEN a MocCoinbase implementation deployed with mocQueueMock and two Pegs", function () {
    beforeEach(async function () {
      this.mocContracts = await fixtureDeployedMocCoinbaseWith2TPs();
      this.mocFunctions = await mocFunctionsCoinbase(this.mocContracts);
    });
    shouldBehaveLikeLiquidable();
  });
});
