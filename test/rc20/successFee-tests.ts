import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { successFeeBehavior } from "../behaviors/successFee.behavior";
import { timedDescribe, tpParams } from "../helpers/utils";
import { fixtureDeployedMocRC20 } from "./fixture";

timedDescribe("Feature: MocCR20 success fee distribution", function () {
  describe("GIVEN a MocCR20 implementation deployed with mocQueueMock", function () {
    beforeEach(async function () {
      const fixtureDeploy = fixtureDeployedMocRC20(tpParams.length, tpParams, true);
      this.mocContracts = await fixtureDeploy();
      this.mocFunctions = await mocFunctionsRC20(this.mocContracts);
    });
    successFeeBehavior();
  });
});
