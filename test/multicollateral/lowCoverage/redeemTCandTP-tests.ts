import { expect } from "chai";
import { getNamedAccounts } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { Address } from "hardhat-deploy/types";
import { mocFunctionsRC20 } from "../../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../../helpers/mocFunctionsCoinbase";
import { Balance, pEth, timedDescribe } from "../../helpers/utils";
import { MocMultiCollateralGuard } from "../../../typechain";
import { fixtureCase2 } from "../fixture";

timedDescribe("Feature: multicollateral joint redeem TC and TP operation", function () {
  let mocFunctions = new Array<any>(3);
  let buckets = new Array<any>(3);
  let tps = new Array<any>(3);
  let mocMultiCollateralGuard: MocMultiCollateralGuard;
  let alice: Address;

  describe("SCENARIO: bucket 0 below combined coverage and bucket 1 above it", function () {
    async function baseSetup() {
      ({ alice } = await getNamedAccounts());
      const mocContracts = await loadFixture(fixtureCase2);
      ({ mocBucketContracts: buckets, mocPeggedTokens: tps, mocMultiCollateralGuard } = mocContracts);
      mocFunctions[0] = await mocFunctionsRC20({ ...buckets[0], mocMultiCollateralGuard });
      mocFunctions[1] = await mocFunctionsCoinbase({ ...buckets[1], mocMultiCollateralGuard });
    }
    describe("GIVEN 2 Moc implementations deployed with TCs and TPs ", function () {
      let tpBalanceBefore: Balance;
      let combCoverageBefore: Balance;
      async function aliceHasTCAndTPSetup() {
        await loadFixture(baseSetup);
        // add collateral
        await Promise.all([
          mocFunctions[0].mintTC({ from: alice, qTC: 1000, execute: false }),
          mocFunctions[1].mintTC({ from: alice, qTC: 1000, execute: false }),
        ]);

        // add TPs
        await Promise.all([
          mocFunctions[0].mintTP({ tp: tps[0].address, from: alice, qTP: 47000, execute: false }),
          mocFunctions[1].mintTP({ tp: tps[0].address, from: alice, qTP: 23500, execute: false }),
          mocFunctions[0].mintTP({ tp: tps[1].address, from: alice, qTP: 52.5, execute: false }),
          mocFunctions[1].mintTP({ tp: tps[1].address, from: alice, qTP: 52.5, execute: false }),
        ]);

        await mocFunctions[0].executeQueue();
      }
      describe("WHEN TPs prices fall on bucket 0 making combined coverage go below the target", function () {
        async function B0TP0RevaluesSetup() {
          await loadFixture(aliceHasTCAndTPSetup);
          await buckets[0].priceProviders[tps[0].address].poke(pEth(100));
          await buckets[0].priceProviders[tps[1].address].poke(pEth(4));
          // verify that coverage is below the bucket0 target and is not operable
          expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.lessThan(
            await buckets[0].mocImpl.calcCtargemaCA(),
          );
        }
        describe("AND a redeemTCandTP operation is done on bucket 0 for max amount of TP0 (redeem at local cglb)", function () {
          before(async function () {
            await loadFixture(B0TP0RevaluesSetup);
            tpBalanceBefore = await tps[0].balanceOf(alice);
            await mocFunctions[0].redeemTCandTP({ tp: tps[0], from: alice, qTC: "513.993717658473479776", qTP: 47000 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.gt(await tps[0].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("AND a redeemTCandTP operation is done on bucket 1 for max amount of TP0(redeem at ctargemaTP)", function () {
          before(async function () {
            await loadFixture(B0TP0RevaluesSetup);
            tpBalanceBefore = await tps[0].balanceOf(alice);
            await mocFunctions[1].redeemTCandTP({ tp: tps[0], from: alice, qTC: "121.656291265798905800", qTP: 23500 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.gt(await tps[0].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("AND a redeemTCandTP operation is done on bucket 1 for max amount of TP1(redeem at comb ctargemaCA)", function () {
          before(async function () {
            await loadFixture(B0TP0RevaluesSetup);
            tpBalanceBefore = await tps[1].balanceOf(alice);
            await mocFunctions[1].redeemTCandTP({ tp: tps[1], from: alice, qTC: "33.254081987359239100", qTP: 52.5 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.gt(await tps[1].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("WHEN TP0 price falls on bucket 1 making combined coverage below the target", function () {
          async function B1TP0RevaluesSetup() {
            await loadFixture(B0TP0RevaluesSetup);
            await buckets[1].priceProviders[tps[0].address].poke(pEth(50));
          }
          describe("AND a redeemTCandTP operation is done on bucket 0 for max amount of TP0(redeem at comb cglb)", function () {
            before(async function () {
              await loadFixture(B1TP0RevaluesSetup);
              tpBalanceBefore = await tps[0].balanceOf(alice);
              combCoverageBefore = await mocMultiCollateralGuard.getCombinedCglb();
              await mocFunctions[0].redeemTCandTP({
                tp: tps[0],
                from: alice,
                qTC: "241.455851131722259850",
                qTP: 23500,
              });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.gt(await tps[0].balanceOf(alice));
            });
            it("THEN combined coverage increases", async function () {
              expect(combCoverageBefore).to.be.lt(await mocMultiCollateralGuard.getCombinedCglb());
            });
          });
          describe("AND a redeemTCandTP operation is done on bucket 1 for max amount of TP0(redeem at ctargemaTP)", function () {
            before(async function () {
              await loadFixture(B1TP0RevaluesSetup);
              tpBalanceBefore = await tps[0].balanceOf(alice);
              combCoverageBefore = await mocMultiCollateralGuard.getCombinedCglb();
              await mocFunctions[1].redeemTCandTP({ tp: tps[0], from: alice, qTC: 296.1, qTP: 23500 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.gt(await tps[0].balanceOf(alice));
            });
            it("THEN combined coverage increases", async function () {
              expect(combCoverageBefore).to.be.lt(await mocMultiCollateralGuard.getCombinedCglb());
            });
          });
          describe("AND a redeemTCandTP operation is done on bucket 1 for max amount of TP1(redeem at local cglb)", function () {
            before(async function () {
              await loadFixture(B1TP0RevaluesSetup);
              tpBalanceBefore = await tps[1].balanceOf(alice);
              combCoverageBefore = await mocMultiCollateralGuard.getCombinedCglb();
              await mocFunctions[1].redeemTCandTP({ tp: tps[1], from: alice, qTC: "8.268750000000000000", qTP: 52.5 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.gt(await tps[1].balanceOf(alice));
            });
            it("THEN combined coverage increases", async function () {
              expect(combCoverageBefore).to.be.lt(await mocMultiCollateralGuard.getCombinedCglb());
            });
          });
        });
      });
    });
  });
});
