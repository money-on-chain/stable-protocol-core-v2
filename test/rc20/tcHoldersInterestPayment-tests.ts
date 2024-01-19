import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { tcHoldersInterestPaymentBehavior } from "../behaviors/tcHoldersInterestPayment.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixturedDeployedMocRC20DefaultWithQueue } from "./fixture";

timedDescribe("Feature: MocCARC20 TC holders interest payment", function () {
  describe("GIVEN a MocCARC20 implementation deployed", function () {
    before(async function () {
      this.mocContracts = await loadFixture(fixturedDeployedMocRC20DefaultWithQueue);
      this.mocFunctions = await mocFunctionsRC20(this.mocContracts);
    });
    tcHoldersInterestPaymentBehavior();
  });
});
