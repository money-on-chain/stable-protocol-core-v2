import { expect } from "chai";
import { getNamedAccounts } from "hardhat";
import { Address } from "hardhat-deploy/types";
import { MocMultiCollateralGuard, MocRC20, PriceProviderMock } from "../../typechain";
import { assertPrec } from "../helpers/assertHelper";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { deployAndAddPeggedToken, ERRORS, ERROR_SELECTOR, pEth, tpParams } from "../helpers/utils";
import { fixtureDeployedMulticollateral } from "./fixture";

describe("Feature: multicollateral real TP available to mint", function () {
  let mocFunctions = new Array<any>(3);
  let bucket0: any;
  let bucket1: any;
  let bucket2: any;
  let tp0: MocRC20;
  let tp1: MocRC20;
  let bucket0PriceTP1: PriceProviderMock;
  let bucket1PriceTP0: PriceProviderMock;
  let bucket2PriceTP1: PriceProviderMock;
  let deployer: Address;
  let mocMultiCollateralGuard: MocMultiCollateralGuard;
  let verifyCoverage: () => Promise<void>;
  let expectFail = async (bucket: any, tx: any) =>
    expect(await tx)
      .to.emit(bucket.mocQueue, "OperationError")
      .withArgs(
        (await bucket.mocQueue.operIdCount()).sub(1),
        ERROR_SELECTOR.INSUFFICIENT_TP_TO_MINT,
        "Insufficient tp to mint",
      );

  describe("GIVEN 3 mocCore implementation deployed with TP0 added on buckets 0 and 1 and TP1 on bucket 0 and 2", function () {
    beforeEach(async function () {
      ({ deployer } = await getNamedAccounts());
      const fixtureDeploy = fixtureDeployedMulticollateral(3, 0);
      const mocContracts = await fixtureDeploy();
      ({
        mocBucketContracts: [bucket0, bucket1, bucket2],
        mocMultiCollateralGuard,
      } = mocContracts);
      mocFunctions[0] = await mocFunctionsRC20(bucket0);
      mocFunctions[1] = await mocFunctionsCoinbase(bucket1);
      mocFunctions[2] = await mocFunctionsRC20(bucket2);
      // deploy and TP0 to bucket 0
      ({ mocPeggedToken: tp0 } = await deployAndAddPeggedToken(bucket0.mocImpl, tpParams[0]));
      // deploy and add TP1 to bucket 0
      ({ mocPeggedToken: tp1, priceProvider: bucket0PriceTP1 } = await deployAndAddPeggedToken(
        bucket0.mocImpl,
        tpParams[1],
      ));
      // add TP0 to bucket 1
      ({ priceProvider: bucket1PriceTP0 } = await deployAndAddPeggedToken(bucket1.mocImpl, tpParams[0], tp0));
      // add TP1 to bucket 2
      ({ priceProvider: bucket2PriceTP1 } = await deployAndAddPeggedToken(bucket2.mocImpl, tpParams[1], tp1));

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
    describe("WHEN mints 1000 TC on bucket 0 and 500 TC on bucket 1 and bucket 2", () => {
      beforeEach(async () => {
        await mocFunctions[0].mintTC({ from: deployer, qTC: 1000 });
        await mocFunctions[1].mintTC({ from: deployer, qTC: 500 });
        await mocFunctions[2].mintTC({ from: deployer, qTC: 500 });
      });
      it("THEN there are TP 0 available to mint: 51746 on bucket 0 and 25873 on bucket 1", async () => {
        // bucket 0:
        //  AC: 1000
        //  lckAC: 0
        // ctargemaTP0: 5.54 => TPAvailableToMint: 51746.07

        // bucket 1:
        //  AC: 500
        //  lckAC: 0
        //  ctargemaTP0: 5.54 => TPAvailableToMint: 25873.03

        // realTPtoMint = min(51746.07, 51746.07 + 25873.03)
        assertPrec(
          await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
          "51746.074603306471719859",
        );
        // realTPtoMint = min(25873.05, 51746.07 + 25873.03)
        assertPrec(
          await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address),
          "25873.037301653235859929",
        );
      });
      it("THEN there are TP 1 available to mint: 1657 on bucket 0 and 828 on bucket 2", async () => {
        // bucket 0:
        //  AC: 1000
        //  lckAC: 0
        // ctargemaTP1: 4.16 => TPAvailableToMint: 1657.89

        // bucket 2:
        //  AC: 500
        //  lckAC: 0
        //  ctargemaTP1: 4.16 => TPAvailableToMint: 828.94

        // realTPtoMint = min(1657.89, 1657.89 + 828.94)
        assertPrec(
          await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp1.address),
          "1657.894736842105263506",
        );
        // realTPtoMint = min(828.94, 1657.89 + 828.94)
        assertPrec(
          await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket2.mocImpl.address, tp1.address),
          "828.947368421052631753",
        );
      });
      describe("WHEN ask for TP 0 real available to mint on bucket 2", () => {
        it("THEN reverts by invalid address because TP 0 is not added on bucket 2", async () => {
          await expect(
            mocMultiCollateralGuard.getRealTPAvailableToMint(bucket2.mocImpl.address, tp0.address),
          ).to.be.revertedWithCustomError(bucket2.mocImpl, ERRORS.INVALID_ADDRESS);
        });
      });
      describe("WHEN tries to mint 51746 TP 0 + 1 on bucket 0", () => {
        it("THEN Operations fails as there is not enough TP to mint, and Operation Error event is emitted", async () => {
          await expectFail(bucket0, mocFunctions[0].mintTP({ tp: tp0.address, qTP: "51746.074603306471719860" }));
        });
      });
      describe("WHEN mints 51746 TP 0 on bucket 0", () => {
        beforeEach(async () => {
          await mocFunctions[0].mintTP({ tp: tp0.address, qTP: "51746.074603306471719859" });
        });
        it("THEN there are TP 0 available to mint: 0 on bucket 0 and 25873 on bucket 1", async () => {
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
            0,
            undefined,
            10,
          );
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address),
            "25873.037301653235859929",
          );
        });
        it("THEN buckets are still above its local coverage and the combined one", async () => {
          await verifyCoverage();
        });
      });
      describe("WHEN tries to mint 25873 TP 0 + 1 on bucket 1", () => {
        it("THEN Operations fails as there is not enough TP to mint, and Operation Error event is emitted", async () => {
          await expectFail(bucket1, mocFunctions[1].mintTP({ tp: tp0.address, qTP: "25873.037301653235859930" }));
        });
      });
      describe("WHEN mints 25873 TP 0 on bucket 1", () => {
        beforeEach(async () => {
          await mocFunctions[1].mintTP({ tp: tp0.address, qTP: "25873.037301653235859929" });
        });
        it("THEN there are TP 0 available to mint: 51746 on bucket 0 and 0 on bucket 1", async () => {
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
            "51746.074603306471719859",
          );
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address),
            0,
            undefined,
            200,
          );
        });
        it("THEN buckets are still above its local coverage and the combined one", async () => {
          await verifyCoverage();
        });
        describe("AND mints 51746 TP 0 on bucket 0", () => {
          beforeEach(async () => {
            await mocFunctions[0].mintTP({ tp: tp0.address, qTP: "51746.074603306471719859" });
          });
          it("THEN there are not TP 0 available to mint on any bucket", async () => {
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
              0,
              undefined,
              10,
            );
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address),
              0,
              undefined,
              200,
            );
          });
          it("THEN buckets are still above its local coverage and the combined one", async () => {
            await verifyCoverage();
          });
        });
      });
      describe("AND mints 2350 TP 0 on bucket 0 and 23500 TP 0 on bucket 1", () => {
        beforeEach(async () => {
          await mocFunctions[0].mintTP({ tp: tp0.address, from: deployer, qTP: 2350 });
          await mocFunctions[1].mintTP({ tp: tp0.address, from: deployer, qTP: 23500 });
        });
        it("THEN there are TP 0 available to mint: 49396 on bucket 0 and 2373 on bucket 1", async () => {
          // bucket 0:
          //  AC: 1010
          //  lckAC: 10
          // ctargemaTP0: 5.54 => TPAvailableToMint: 49396.07

          // bucket 1:
          //  AC: 600
          //  lckAC: 10
          //  ctargemaTP0: 5.54 => TPAvailableToMint: 2373.03

          // realTPtoMint = min(49396.07, 49396.07 + 2373.03)
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
            "49396.074603306471719859",
          );
          // realTPtoMint = min(2373.03, 49396.07 + 2373.03)
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address),
            "2373.037301653235859929",
          );
        });
        it("THEN there are TP 1 available to mint: 1582 on bucket 0 and 828 on bucket 2", async () => {
          // bucket 0:
          //  AC: 1010
          //  lckAC: 10
          // ctargemaTP1: 4.16 => TPAvailableToMint: 1582.60

          // bucket 2:
          //  AC: 500
          //  lckAC: 0
          //  ctargemaTP1: 4.16 => TPAvailableToMint: 828.94

          // realTPtoMint = min(1582.60, 1582.60 + 828.94)
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp1.address),
            "1582.602984541149138044",
          );
          // realTPtoMint = min(828.94, 1582.60 + 828.94)
          assertPrec(
            await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket2.mocImpl.address, tp1.address),
            "828.947368421052631753",
          );
        });
        describe("WHEN TP0 price goes to 150 on bucket 1", () => {
          beforeEach(async () => {
            await bucket1PriceTP0.poke(pEth(150));
          });
          it("THEN there are TP 0 available to mint: 42521 on bucket 0 and 0 on bucket 1", async () => {
            // bucket 0:
            //  AC: 1010
            //  lckAC: 10
            // ctargemaTP0: 5.54 => TPAvailableToMint: 49396.07

            // bucket 1:
            //  AC: 600
            //  lckAC: 156.66
            //  ctargemaTP0: 5 => TPAvailableToMint: -6875

            // realTPtoMint = min(49396.07, 49396.07 - 6875)
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
              "42521.074603306471719984",
            );
            // realTPtoMint = min(0, 49396.07 - 6875)
            assertPrec(await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address), 0);
          });
        });
        describe("WHEN TP0 price goes to 300 on bucket 1", () => {
          beforeEach(async () => {
            await bucket1PriceTP0.poke(pEth(300));
          });
          it("THEN there are TP 0 available to mint: 47768 on bucket 0 and 0 on bucket 1", async () => {
            // bucket 0:
            //  AC: 1010
            //  lckAC: 10
            // ctargemaTP0: 5.54 => TPAvailableToMint: 49396.07

            // bucket 1:
            //  AC: 600
            //  lckAC: 78.33
            //  nACgain: 2.16
            //  ctargemaTP0: 7.07 => TPAvailableToMint: -1627.08

            // realTPtoMint = min(49396.07, 49396.07 - 1627.08)
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
              "47768.985252705521382361",
            );
            // realTPtoMint = min(0, 49396.07 - 1627.08)
            assertPrec(await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address), 0);
          });
        });
        describe("AND mints 525 TP 1 on bucket 0 and bucket 2", () => {
          beforeEach(async () => {
            await mocFunctions[0].mintTP({ tp: tp1.address, from: deployer, qTP: 525 });
            await mocFunctions[2].mintTP({ tp: tp1.address, from: deployer, qTP: 525 });
          });
          it("THEN there are TP 0 available to mint: 33009 on bucket 0 and 2373 on bucket 1", async () => {
            // bucket 0:
            //  AC: 1110
            //  lckAC: 110
            // ctargemaTP0: 5.54 => TPAvailableToMint: 33009.81

            // bucket 1:
            //  AC: 600
            //  lckAC: 10
            //  ctargemaTP0: 5.54 => TPAvailableToMint: 2373.03

            // realTPtoMint = min(33009.81, 33009.81 + 2373.03)
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
              "33009.817645592755683344",
            );
            // realTPtoMint = min(2373.03, 33009.81 + 2373.03)
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address),
              "2373.037301653235859929",
            );
          });
          it("THEN there are TP 1 available to mint: 1057 on bucket 0 and 303 on bucket 2", async () => {
            // bucket 0:
            //  AC: 1110
            //  lckAC: 110
            // ctargemaTP1: 4.16 => TPAvailableToMint: 1057.60

            // bucket 2:
            //  AC: 600
            //  lckAC: 100
            //  ctargemaTP1: 4.16 => TPAvailableToMint: 303.94

            // realTPtoMint = min(1057.60, 1057.60 + 303.94)
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp1.address),
              "1057.602984541149138193",
            );
            // realTPtoMint = min(303.94, 1057.60 + 303.94)
            assertPrec(
              await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket2.mocImpl.address, tp1.address),
              "303.947368421052631753",
            );
          });
          describe("WHEN TP1 price goes to 1 on bucket 2", () => {
            beforeEach(async () => {
              await bucket2PriceTP1.poke(pEth(1));
            });
            it("THEN TP 0 available to mint didn't change: 33009 on bucket 0 and 2373 on bucket 1", async () => {
              // bucket 0:
              //  AC: 1110
              //  lckAC: 110
              // ctargemaTP0: 5.54 => TPAvailableToMint: 33009.81

              // bucket 1:
              //  AC: 600
              //  lckAC: 10
              //  ctargemaTP0: 5.54 => TPAvailableToMint: 2373.03

              // realTPtoMint = min(33009.81, 33009.81 + 2373.03)
              assertPrec(
                await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp0.address),
                "33009.817645592755683344",
              );
              assertPrec(
                await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket1.mocImpl.address, tp0.address),
                "2373.037301653235859929",
              );
            });
            it("THEN there are TP 1 available to mint: 632 on bucket 0 and 0 on bucket 2", async () => {
              // bucket 0:
              //  AC: 1110
              //  lckAC: 110
              // ctargemaTP1: 4.16 => TPAvailableToMint: 1057.60

              // bucket 2:
              //  AC: 600
              //  lckAC: 525
              //  ctargemaTP1: 4 => TPAvailableToMint: -500

              // realTPtoMint = min(1057.60, 1057.60 - 500)
              assertPrec(
                await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp1.address),
                "557.602984541149138193",
              );
              // realTPtoMint = min(0, 1057.60 - 500)
              assertPrec(
                await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket2.mocImpl.address, tp1.address),
                0,
              );
            });
            describe("WHEN TP1 is updated to 3, being 354 TP1 available on bucket 0 and -500 on bucket 2", () => {
              beforeEach(async () => {
                await bucket0PriceTP1.poke(pEth(3));
              });
              it("THEN there are not TP1 available to mint on any bucket because bucket 2 limits bucket 0", async () => {
                // bucket 0:
                //  AC: 1110
                //  lckAC: 185
                // ctargemaTP1: 4 => TPAvailableToMint: 354.58

                // bucket 2:
                //  AC: 600
                //  lckAC: 525
                //  ctargemaTP1: 4 => TPAvailableToMint: -500

                // realTPtoMint = min(354.58, 354.58 - 500)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp1.address),
                  0,
                );
                // realTPtoMint = min(0, 1057.60 - 500)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket2.mocImpl.address, tp1.address),
                  0,
                );
              });
            });
            describe("WHEN TP1 is updated to 1, being -348 TP1 available on bucket 0 and -500 on bucket 2", () => {
              beforeEach(async () => {
                await bucket0PriceTP1.poke(pEth(1));
              });
              it("THEN there are not TP1 available to mint on any bucket", async () => {
                // bucket 0:
                //  AC: 1110
                //  lckAC: 535
                // ctargemaTP1: 4 => TPAvailableToMint: -348.47

                // bucket 2:
                //  AC: 600
                //  lckAC: 525
                //  ctargemaTP1: 4 => TPAvailableToMint: -500

                // realTPtoMint = min(0, -348.47 - 500)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket0.mocImpl.address, tp1.address),
                  0,
                );
                // realTPtoMint = min(0, 1057.60 - 500)
                assertPrec(
                  await mocMultiCollateralGuard.getRealTPAvailableToMint(bucket2.mocImpl.address, tp1.address),
                  0,
                );
              });
            });
          });
        });
      });
    });
  });
});
