import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { tcHoldersInterestPaymentBehavior } from "../behaviors/tcHoldersInterestPayment.behavior";
import { timedDescribe } from "../helpers/utils";
import { fixtureDeployedMocCoinbaseDefaultWithQueue } from "./fixture";

timedDescribe("Feature: MocCoinbase TC holders interest payment", function () {
  describe("GIVEN a MocCoinbase implementation deployed with mocQueueMock", function () {
    before(async function () {
      this.mocContracts = await loadFixture(fixtureDeployedMocCoinbaseDefaultWithQueue);
      this.mocFunctions = await mocFunctionsCoinbase(this.mocContracts);
    });
    tcHoldersInterestPaymentBehavior();
  });
});
