import { expect } from "chai";
import { getNamedAccounts } from "hardhat";
import { Address } from "hardhat-deploy/types";
import { MocMultiCollateralGuard, MocRC20, PriceProviderMock } from "../../typechain";
import { assertPrec } from "../helpers/assertHelper";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { deployAndAddPeggedToken, ERROR_SELECTOR, pEth, tpParams } from "../helpers/utils";
import { fixtureDeployedMulticollateral } from "./fixture";

describe("Feature: multicollateral real TC available to redeem", function () {
  let mocFunctions = new Array<any>(2);
  let bucket0: any;
  let bucket1: any;
  let deployer: Address;
  let tp0: MocRC20;
  let tp0PriceProviderForBucket0: PriceProviderMock;
  let tp0PriceProviderForBucket1: PriceProviderMock;
  let mocMultiCollateralGuard: MocMultiCollateralGuard;
  let verifyCoverage: () => Promise<void>;
  let expectFail = async (bucket: any, tx: any) =>
    expect(await tx)
      .to.emit(bucket.mocQueue, "OperationError")
      .withArgs(
        (await bucket.mocQueue.operIdCount()).sub(1),
        ERROR_SELECTOR.INSUFFICIENT_TC_TO_REDEEM,
        "Insufficient tc to redeem",
      );

  describe("GIVEN 2 Moc implementations deployed with TP0 added on both buckets", function () {
    beforeEach(async function () {
      ({ deployer } = await getNamedAccounts());
      const fixtureDeploy = fixtureDeployedMulticollateral(2, 0);
      const mocContracts = await fixtureDeploy();
      ({
        mocBucketContracts: [bucket0, bucket1],
        mocMultiCollateralGuard,
      } = mocContracts);
      mocFunctions[0] = await mocFunctionsRC20(bucket0);
      mocFunctions[1] = await mocFunctionsCoinbase(bucket1);

      // deploy and add TP0 to bucket 0
      ({ mocPeggedToken: tp0, priceProvider: tp0PriceProviderForBucket0 } = await deployAndAddPeggedToken(
        bucket0.mocImpl,
        tpParams[0],
      ));
      // add TP0 to bucket 1
      ({ priceProvider: tp0PriceProviderForBucket1 } = await deployAndAddPeggedToken(
        bucket1.mocImpl,
        tpParams[0],
        tp0,
      ));

      verifyCoverage = async () => {
        const [
          { cglob: bucket0LocalCglb },
          { cglob: bucket1LocalCglb },
          bucket0CtargemaCA,
          bucket1CtargemaCA,
          combinedCglb,
          combinedCtargemaCA,
        ] = await Promise.all([
          bucket0.mocImpl.getCglbAndLckAC(),
          bucket1.mocImpl.getCglbAndLckAC(),
          bucket0.mocImpl.calcCtargemaCA(),
          bucket1.mocImpl.calcCtargemaCA(),
          mocMultiCollateralGuard.getCombinedCglb(),
          mocMultiCollateralGuard.getCombinedCtargemaCA(),
        ]);
        expect(bucket0LocalCglb).be.greaterThanOrEqual(bucket0CtargemaCA);
        expect(bucket1LocalCglb).be.greaterThanOrEqual(bucket1CtargemaCA);
        expect(combinedCglb).be.greaterThanOrEqual(combinedCtargemaCA);
      };
    });
    describe("WHEN mints 1000 TC on bucket 0 and 500 TC on bucket 1", () => {
      beforeEach(async () => {
        await mocFunctions[0].mintTC({ from: deployer, qTC: 1000 });
        await mocFunctions[1].mintTC({ from: deployer, qTC: 500 });
      });
      it("THEN all the TC are available to redeem", async () => {
        assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address), 1000);
        assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address), 500);
      });
      describe("AND mints 2350 TP 0 on bucket 0", () => {
        beforeEach(async () => {
          await mocFunctions[0].mintTP({ tp: tp0.address, from: deployer, qTP: 2350 });
        });
        it("THEN there are TC are available to redeem: 954.58 on bucket 0 and 500 on bucket 1", async () => {
          // bucket 0:
          //  AC: 1010
          //  lckAC: 10
          //  pTCac: 1
          // ctargEma: 5.54 => TCAvailableToRedeem: 954.58

          // bucket 1:
          //  AC: 500
          //  pTCac: 1
          //  lckAC: 0 => TCAvailableToRedeem: 500

          // nf1 : 1
          // realTCtoRedeemOnCA = (954.58*1) + (500*1*1) = 1454.58

          // realTCtoRedeem = min(1454.58/1, 954.58)
          assertPrec(
            await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address),
            "954.585927183550273540",
          );
          // realTCtoRedeem = min(1454.58/1*1, 500)
          assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address), 500);
        });
        describe("AND mints 23500 TP 0 on bucket 1", () => {
          beforeEach(async () => {
            await mocFunctions[1].mintTP({ tp: tp0.address, from: deployer, qTP: 23500 });
          });
          it("THEN there are TC are available to redeem: 954.58 on bucket 0 and 45.85 on bucket 1", async () => {
            // bucket 0:
            //  AC: 1010
            //  lckAC: 10
            //  pTCac: 1
            // ctargEma: 5.54 => TCAvailableToRedeem: 954.58

            // bucket 1:
            //  AC: 600
            //  pTCac: 1
            //  lckAC: 100
            //  ctargEma: 5.54 => TCAvailableToRedeem: 45.85

            // nf1 : 1
            // realTCtoRedeemOnCA = (954.58*1) + (45.85*1*1) = 1000.44

            // realTCtoRedeem = min(1000.44/1, 954.58)
            assertPrec(
              await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address),
              "954.585927183550273540",
            );
            // realTCtoRedeem = min(1000.44/1*1, 45.85)
            assertPrec(
              await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address),
              "45.859271835502735400",
            );
          });
          describe("WHEN TP0 price goes to 150 on bucket 1", () => {
            beforeEach(async () => {
              await tp0PriceProviderForBucket1.poke(pEth(150));
            });
            it("THEN there are TC are available to redeem: 667.36 on bucket 0 and 0 on bucket 1", async () => {
              // bucket 0:
              //  AC: 1010
              //  lckAC: 10
              //  pTCac: 1
              // ctargEma: 5.54 => TCAvailableToRedeem: 954.58

              // bucket 1:
              //  AC: 600
              //  pTCac: 0.88
              //  lckAC: 156.66
              //  ctargEma: 5 => TCAvailableToRedeem: -206.76

              // nf1 : 1.566
              // realTCtoRedeemOnCA = (954.58*1) + (-206.76*1.566*0.88) = 667.36

              // realTCtoRedeem = min(667.36/1, 954.58)
              assertPrec(
                await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address),
                "667.363704961328051445",
              );
              // realTCtoRedeem = min(667.36/0.88*1.566, -206.76)
              assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address), 0);
            });
            it("THEN combined ctargemaCA is still above the combined coverage", async () => {
              expect(await mocMultiCollateralGuard.getCombinedCglb()).be.greaterThanOrEqual(
                await mocMultiCollateralGuard.getCombinedCtargemaCA(),
              );
            });
          });
          describe("WHEN TP0 price goes to 300 on bucket 1", () => {
            beforeEach(async () => {
              await tp0PriceProviderForBucket1.poke(pEth(300));
            });
            it("THEN there are TC are available to redeem: 928.77 on bucket 0 and 0 on bucket 1", async () => {
              // bucket 0:
              //  AC: 1010
              //  lckAC: 10
              //  pTCac: 1
              // ctargEma: 5.54 => TCAvailableToRedeem: 954.58

              // bucket 1:
              //  AC: 600
              //  pTCac: 1.017
              //  lckAC: 78.33
              //  nACGain: 2.16
              //  ctargEma: 7.07 => TCAvailableToRedeem: -32.38

              // nf1 : 0.783
              // realTCtoRedeemOnCA = (954.58*1) + (-32.38*0.783*1.017) = 928.77

              // realTCtoRedeem = min(928.77/1, 954.58)
              assertPrec(
                await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address),
                "928.779889014651323710",
              );
              // realTCtoRedeem = min(928.77/1.017*0.783, -32.38)
              assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address), 0);
            });
            it("THEN combined ctargemaCA is still above the combined coverage", async () => {
              expect(await mocMultiCollateralGuard.getCombinedCglb()).be.greaterThanOrEqual(
                await mocMultiCollateralGuard.getCombinedCtargemaCA(),
              );
            });
          });
          describe("WHEN TP0 is updated being 37 TC available on bucket 0 and -787 on bucket 1", () => {
            beforeEach(async () => {
              await tp0PriceProviderForBucket0.poke(pEth(12));
              await tp0PriceProviderForBucket1.poke(pEth(100));
            });
            it("THEN there are not TC available to redeem on any bucket because bucket 1 limits bucket 0", async () => {
              // bucket 0:
              //  AC: 1010
              //  lckAC: 195.83
              //  pTCac: 0.814
              // ctargEma: 5 => TCAvailableToRedeem: 37.8

              // bucket 1:
              //  AC: 600
              //  pTCac: 0.73
              //  lckAC: 235
              //  ctargEma: 5 => TCAvailableToRedeem: -787.67
              assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address), 0);
              assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address), 0);
            });
          });
          describe("WHEN TP0 price goes to 220 on bucket 1", () => {
            beforeEach(async () => {
              await tp0PriceProviderForBucket1.poke(pEth(220));
            });
            it("THEN there are TC are available to redeem: 954.58 on bucket 0 and 46.49 on bucket 1", async () => {
              // bucket 0:
              //  AC: 1010
              //  lckAC: 10
              //  pTCac: 1
              // ctargEma: 5.54 => TCAvailableToRedeem: 954.58

              // bucket 1:
              //  AC: 600
              //  pTCac: 0.98
              //  lckAC: 100
              //  ctargEma: 5.18 => TCAvailableToRedeem: 46.49

              // nf1 : 1.06
              // realTCtoRedeemOnCA = (954.58*1) + (46.49*1.06*0.98) = 1003.57

              // realTCtoRedeem = min(1003.57/1, 954.58)
              assertPrec(
                await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address),
                "954.585927183550273540",
              );
              // realTCtoRedeem = min(1003.574/0.98*1.06, 46.49)
              assertPrec(
                await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address),
                "46.493270985302312412",
              );
            });
            describe("WHEN tries to redeem 954.58 TC + 1 on bucket 0", () => {
              it("THEN Operations fails with Insufficient tc to redeem, and Operation Error event is emitted", async () => {
                await expectFail(bucket0, await mocFunctions[0].redeemTC({ qTC: "954.585927183550273541" }));
              });
            });
            describe("WHEN tries to redeem 46.49 TC + 1 on bucket 1", () => {
              it("THEN Operations fails with Insufficient tc to redeem, and Operation Error event is emitted", async () => {
                await expectFail(bucket1, await mocFunctions[1].redeemTC({ qTC: "46.493270985302312413" }));
              });
            });
            describe("WHEN redeems 954.58 TC on bucket 0", () => {
              beforeEach(async () => {
                await mocFunctions[0].redeemTC({ from: deployer, qTC: "954.585927183550273540" });
              });
              it("THEN there are TC are available to redeem: 0 on bucket 0 and 46.49 on bucket 1", async () => {
                // bucket 0:
                //  AC: 55.41
                //  lckAC: 10
                //  pTCac: 1
                // ctargEma: 5.54 => TCAvailableToRedeem: 0

                // bucket 1:
                //  AC: 600
                //  pTCac: 0.98
                //  lckAC: 100
                //  ctargEma: 5.18 => TCAvailableToRedeem: 46.49

                // nf1 : 1.06
                // realTCtoRedeemOnCA = (0*1) + (46.49*1.06*0.98) = 48.98

                // realTCtoRedeem = min(48.98/1, 0)
                assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address), 0);
                // realTCtoRedeem = min(48.98/0.98*1.06, 46.49)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address),
                  "46.493270985302312412",
                );
              });
              it("THEN buckets are still above its local coverage and the combined one", async () => {
                await verifyCoverage();
              });
              describe("AND tries to redeem on bucket 0 again", () => {
                it("THEN Operations fails with Insufficient tc to redeem, and Operation Error event is emitted", async () => {
                  await expectFail(bucket0, await mocFunctions[0].redeemTC({ qTC: 1, precision: false }));
                });
              });
            });
            describe("WHEN redeems 46.49 TC on bucket 1", () => {
              beforeEach(async () => {
                await mocFunctions[1].redeemTC({ from: deployer, qTC: "46.493270985302312412" });
              });
              it("THEN there are TC are available to redeem: 954.58 on bucket 0 and 0 on bucket 1", async () => {
                // bucket 0:
                //  AC: 1010
                //  lckAC: 10
                //  pTCac: 1
                // ctargEma: 5.54 => TCAvailableToRedeem: 954.58

                // bucket 1:
                //  AC: 554.14
                //  pTCac: 0.98
                //  lckAC: 100
                //  ctargEma: 5.18 => TCAvailableToRedeem: 0

                // nf1 : 1.06
                // realTCtoRedeemOnCA = (954.58*1) + (0*1.06*0.98) = 954.58

                // realTCtoRedeem = min(954.58/1, 954.58)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address),
                  "954.585927183550273540",
                );
                // realTCtoRedeem = min(954.58/0.98*1.06, 0)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address),
                  0,
                  undefined,
                  1,
                );
              });
              it("THEN buckets are still above its local coverage and the combined one", async () => {
                await verifyCoverage();
              });
              describe("AND tries to redeem on bucket 1 again", () => {
                it("THEN Operations fails with Insufficient tc to redeem, and Operation Error event is emitted", async () => {
                  await expectFail(bucket1, await mocFunctions[1].redeemTC({ qTC: 1, precision: false }));
                });
              });
              describe("AND redeems 954.58 TC on bucket 0", () => {
                beforeEach(async () => {
                  await mocFunctions[0].redeemTC({ from: deployer, qTC: "954.585927183550273540" });
                });
                it("THEN there are not TC available to redeem on any bucket", async () => {
                  assertPrec(await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address), 0);
                  assertPrec(
                    await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address),
                    0,
                    undefined,
                    1,
                  );
                });
                it("THEN buckets are still above its local coverage and the combined one", async () => {
                  await verifyCoverage();
                });
              });
            });
            describe("WHEN redeems 500 TC on bucket 0", () => {
              beforeEach(async () => {
                await mocFunctions[0].redeemTC({ from: deployer, qTC: 500 });
              });
              it("THEN there are TC are available to redeem: 454.58 on bucket 0 and 46.49 on bucket 1", async () => {
                // bucket 0:
                //  AC: 510
                //  lckAC: 10
                //  pTCac: 1
                // ctargEma: 5.54 => TCAvailableToRedeem: 454.58

                // bucket 1:
                //  AC: 600
                //  pTCac: 0.98
                //  lckAC: 100
                //  ctargEma: 5.18 => TCAvailableToRedeem: 46.49

                // nf1 : 1.06
                // realTCtoRedeemOnCA = (454.58*1) + (46.49*1.06*0.98) = 502.87

                // realTCtoRedeem = min(502.87/1, 454.58)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket0.mocImpl.address),
                  "454.585927183550273540",
                );
                // realTCtoRedeem = min(502.87/0.98*1.06, 46.49)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket1.mocImpl.address),
                  "46.493270985302312412",
                );
              });
            });
          });
        });
      });
    });
  });
});
