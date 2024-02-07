import { expect } from "chai";
import hre, { getNamedAccounts } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { ContractTransaction } from "ethers";
import { Address } from "hardhat-deploy/types";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { Balance, ethersGetBalance, getNetworkDeployParams, timedDescribe } from "../helpers/utils";
import { MocMultiCollateralGuard } from "../../typechain";
import { fixtureCase1 } from "./fixture";

timedDescribe("Feature: multicollateral max operations per batch", function () {
  const { execFeeParams } = getNetworkDeployParams(hre).queueParams;
  let mocFunctions = new Array<any>(3);
  let buckets = new Array<any>(3);
  let mocMultiCollateralGuard: MocMultiCollateralGuard;
  let executor: Address;

  describe("GIVEN 3 Moc implementations deployed", function () {
    before(async function () {
      ({ charlie: executor } = await getNamedAccounts());
      const mocContracts = await loadFixture(fixtureCase1);
      ({ mocBucketContracts: buckets, mocMultiCollateralGuard } = mocContracts);
      mocFunctions[0] = await mocFunctionsRC20({ ...buckets[0], mocMultiCollateralGuard });
      mocFunctions[1] = await mocFunctionsCoinbase({ ...buckets[1], mocMultiCollateralGuard });
      mocFunctions[2] = await mocFunctionsRC20({ ...buckets[2], mocMultiCollateralGuard });
    });
    describe("WHEN more than max batch size valid operations are queued", function () {
      let receiverBalanceBefore: Balance;
      let execTx: ContractTransaction;
      const maxSize = 15;
      const operEnqueued = 20;
      before(async function () {
        await Promise.all(
          Array.from(Array(operEnqueued).keys()).map(i => mocFunctions[i % 2].mintTC({ qTC: i, execute: false })),
        );
      });
      describe("AND queues are executed", function () {
        before(async function () {
          receiverBalanceBefore = await ethersGetBalance(executor);
          execTx = await mocFunctions[0].executeQueue({ recipient: executor });
        });
        it("THEN only max batch size operations are executed", async function () {
          const operExecutedEvents =
            (await execTx.wait()).events?.filter(event => {
              return event.topics[0] === buckets[0].mocQueue.interface.getEventTopic("OperationExecuted");
            }) || [];
          expect(operExecutedEvents.length).to.be.equal(maxSize);
        });
        describe("AND queues are executed again", function () {
          before(async function () {
            execTx = await mocFunctions[0].executeQueue({ recipient: executor });
          });
          it("THEN the remaining operations are executed", async function () {
            const operExecutedEvents =
              (await execTx.wait()).events?.filter(event => {
                return event.topics[0] === buckets[0].mocQueue.interface.getEventTopic("OperationExecuted");
              }) || [];
            expect(operExecutedEvents.length).to.be.equal(operEnqueued - maxSize);
          });
          it("THEN execution Fees are delivered to the receiver account", async function () {
            const receiverBalanceAfter = await ethersGetBalance(executor);
            expect(receiverBalanceAfter.sub(receiverBalanceBefore)).to.be.equal(
              execFeeParams.tcMintExecFee.mul(operEnqueued),
            );
          });
        });
      });
    });
  });
});
