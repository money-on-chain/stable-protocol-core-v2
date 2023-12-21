import { getNamedAccounts } from "hardhat";
import { Address } from "hardhat-deploy/types";
import { MocMultiCollateralGuard, MocRC20, PriceProviderMock } from "../../typechain";
import { assertPrec } from "../helpers/assertHelper";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { CONSTANTS, deployAndAddPeggedToken, pEth, tpParams } from "../helpers/utils";
import { fixtureDeployedMulticollateral } from "./fixture";

describe("Feature: multicollateral combined coverage", function () {
  let mocFunctions = new Array<any>(2);
  let bucket0: any;
  let bucket1: any;
  let deployer: Address;
  let tp0: MocRC20;
  let tp0PriceProviderForBucket1: PriceProviderMock;
  let mocMultiCollateralGuard: MocMultiCollateralGuard;

  describe("GIVEN 2 Moc implementations deployed with TP0 added on both buckets", function () {
    before(async function () {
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
      ({ mocPeggedToken: tp0 } = await deployAndAddPeggedToken(bucket0.mocImpl, tpParams[0]));
      // add TP0 to bucket 1
      ({ priceProvider: tp0PriceProviderForBucket1 } = await deployAndAddPeggedToken(
        bucket1.mocImpl,
        tpParams[0],
        tp0,
      ));
    });
    describe("WHEN mints 100 TC on bucket 0 being bucket 0 and bucket 1 empty", () => {
      before(async () => {
        await mocFunctions[0].mintTC({ from: deployer, qTC: 100 });
      });
      it("THEN combined coverage is max uint256", async () => {
        assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), CONSTANTS.MAX_UINT256);
      });
      describe("AND mints 235 TP 0 on bucket 0 being bucket 1 empty", () => {
        before(async () => {
          await mocFunctions[0].mintTP({ tp: tp0.address, from: deployer, qTP: 235 });
        });
        it("THEN combined coverage is 101", async () => {
          // AC = 101
          // lckAC = 1
          // coverage = 101 / 1 = 101
          assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), 101);
        });
        describe("WHEN mints 1000 TC on bucket 1", () => {
          before(async () => {
            await mocFunctions[1].mintTC({ from: deployer, qTC: 1000 });
          });
          it("THEN combined coverage is still 101 because not TP were minted on bucket 1", async () => {
            // AC = 101
            // lckAC = 1
            // coverage = 101 / 1 = 101
            assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), 101);
          });
          describe("AND mints 23500 TP 0 on bucket 1", () => {
            before(async () => {
              await mocFunctions[1].mintTP({ tp: tp0.address, from: deployer, qTP: 23500 });
            });
            it("THEN combined coverage is 11.89 with normalization factor == 1", async () => {
              // AC bucket 0 = 101
              // lckAC bucket 0 = 1
              // coverage bucket 0 = 101 / 1 = 101
              // AC bucket 1 = 1100
              // lckAC bucket 1 = 100
              // coverage bucket 1 = 1100 / 100 = 11
              // normalization factor = 1
              // combined coverage = (101 * 1 + 11 * 100) / (100 + 1) = 11.89
              assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "11.891089108910891089");
            });
            describe("AND TP 0 price for bucket 1 goes to 23.5", () => {
              before(async () => {
                await tp0PriceProviderForBucket1.poke(pEth(23.5));
              });
              it("THEN combined coverage is 1.109", async () => {
                // AC bucket 0 = 101
                // lckAC bucket 0 = 1
                // coverage bucket 0 = 101 / 1 = 101
                // AC bucket 1 = 1100
                // lckAC bucket 1 = 1000
                // coverage bucket 1 = 1100 / 1000 = 1.1
                // normalization factor AC1 = 235 / 23.5 = 10
                // lckAC1 normalized = 1000 * 10 = 10000 AC0
                // combined coverage = (101 * 1 + 1.1 * 10000) / (1 + 10000) = 1.109
                assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "1.109989001099890010");
              });
            });
            describe("AND TP 0 price for bucket 1 goes to 2350", () => {
              before(async () => {
                await tp0PriceProviderForBucket1.poke(pEth(2350));
              });
              it("THEN combined coverage is 32.32", async () => {
                // AC bucket 0 = 101
                // lckAC bucket 0 = 1
                // coverage bucket 0 = 101 / 1 = 101
                // AC bucket 1 = 1100
                // lckAC bucket 1 = 10
                // mocGain = 9
                // TPgain in AC = 45
                // coverage bucket 1 = (1100 - 9) / 55 = 19.83
                // normalization factor AC1 = 235 / 2350 = 0.1
                // lckAC1 normalized = 55 * 0.1 = 5.5 AC0
                // combined coverage = (101 * 1 + 19.83 * 5.5) / (1 + 5.5) = 32.32
                assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "32.323076923076923076");
              });
            });
          });
        });
      });
    });
  });
});
