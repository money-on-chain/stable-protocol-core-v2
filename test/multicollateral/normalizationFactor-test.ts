import { getNamedAccounts } from "hardhat";
import { Address } from "hardhat-deploy/types";
import { MocMultiCollateralGuard, MocRC20, PriceProviderMock } from "../../typechain";
import { assertPrec } from "../helpers/assertHelper";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { deployAndAddPeggedToken, deployAndAddPeggedTokens, pEth, tpParams } from "../helpers/utils";
import { fixtureDeployedMulticollateral } from "./fixture";

describe("Feature: multicollateral normalization factor", function () {
  let mocFunctions = new Array<any>(2);
  let bucket0: any;
  let bucket1: any;
  let deployer: Address;
  let mocPeggedTokens: MocRC20[];
  let priceProviderForBucket1: PriceProviderMock[];
  let mocMultiCollateralGuard: MocMultiCollateralGuard;

  describe("GIVEN 2 Moc implementations deployed with 5 TP added, AC0 price is 5 times AC1 price", function () {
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
      // add TPs to bucket 0
      ({ mocPeggedTokens } = await deployAndAddPeggedTokens(bucket0.mocImpl, 5, tpParams));
      // deploy priceProviders for bucket 1 with prices multiplied by 5
      const bucket1Params = tpParams.map(param => ({ ...param, price: param.price.mul(5) }));
      // add TPs to bucket 1
      priceProviderForBucket1 = await Promise.all(
        mocPeggedTokens.map(
          async (peggedToken, i) =>
            (
              await deployAndAddPeggedToken(bucket1.mocImpl, bucket1Params[i], peggedToken)
            ).priceProvider,
        ),
      );
      // add collateral to bucket 0
      await mocFunctions[0].mintTC({ from: deployer, qTC: 1000 });
      // add collateral to bucket 1
      await mocFunctions[1].mintTC({ from: deployer, qTC: 1000 });
    });
    describe("AND mints 2350 TP 0 to bucket 0 and 11750 TP 0 to bucket 1", () => {
      before(async () => {
        await mocFunctions[0].mintTP({ tp: mocPeggedTokens[0].address, from: deployer, qTP: 2350 });
        await mocFunctions[1].mintTP({ tp: mocPeggedTokens[0].address, from: deployer, qTP: 11750 });
      });
      it("THEN combined coverage is 101 nf1 == 0.2", async () => {
        // AC bucket 0 = 1010
        // lckAC bucket 0 = 10
        // coverage bucket 0 = 1010 / 10 = 101

        // AC bucket 1 = 1010
        // lckAC bucket 1 = 10
        // coverage bucket 1 = 1010 / 10 = 101

        // normalization factor AC1 = 235 / 1175 = 0.2
        // lckAC1 normalized = 10 * 0.2 = 2 AC0
        // combined coverage = (101 * 10 + 101 * 2) / (10 + 2) = 101
        assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), 101);
      });
      describe("AND mints 525 TP 1 to bucket 0", () => {
        before(async () => {
          await mocFunctions[0].mintTP({ tp: mocPeggedTokens[1].address, from: deployer, qTP: 525 });
        });
        it("THEN normalization factor AC1 is 0.2", async () => {
          // AC bucket 0 = 1110
          // lckAC bucket 0 = 110
          // coverage bucket 0 = 1110 / 110 = 10.09

          // AC bucket 1 = 1010
          // lckAC bucket 1 = 10
          // coverage bucket 1 = 1010 / 10 = 101

          // normalization factor AC1 = 235 / 1175 = 0.2
          assertPrec((await mocMultiCollateralGuard.getNormalizationFactors())[1], 0.2);
        });
        it("THEN combined coverage is 11.71 with nf1 == 0.2", async () => {
          // lckAC1 normalized = 10 * 0.2 = 2 AC0
          // combined coverage = (10.09 * 110 + 101 * 2) / (110 + 2) = 11.71
          assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "11.714285714285714285");
        });
        describe("AND TP 1 price goes to 105 for bucket 1, decreasing the nf1 to 0.17", () => {
          before(async () => {
            await priceProviderForBucket1[1].poke(pEth(105));
          });
          it("THEN normalization factor AC1 is 0.17", async () => {
            // AC bucket 0 = 1110
            // lckAC bucket 0 = 110
            // coverage bucket 0 = 1110 / 110 = 10.09

            // AC bucket 1 = 1010
            // lckAC bucket 1 = 10
            // coverage bucket 1 = 1010 / 10 = 101

            // normalization factor AC1 = 0.17
            assertPrec((await mocMultiCollateralGuard.getNormalizationFactors())[1], 0.17);
          });
          // TODO: review this if we change avg calculation by the median
          it("THEN combined coverage is 11.47 with nf1 == 0.17", async () => {
            // lckAC1 normalized = 10 * 0.17 = 1.7 AC0
            // combined coverage = (10.09 * 110 + 101 * 1.7) / (110 + 1.7) = 11.47
            assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "11.474485228290062667");
          });
        });
        describe("AND TP 1 price goes to 5.25 for bucket 1, incrementing the nf1 to 1.16", () => {
          before(async () => {
            await priceProviderForBucket1[1].poke(pEth(1.05));
          });
          it("THEN normalization factor AC1 is 1.16", async () => {
            // AC bucket 0 = 1110
            // lckAC bucket 0 = 110
            // coverage bucket 0 = 1110 / 110 = 10.09

            // AC bucket 1 = 1010
            // lckAC bucket 1 = 10
            // coverage bucket 1 = 1010 / 10 = 101

            // normalization factor AC1 = 1.16
            assertPrec((await mocMultiCollateralGuard.getNormalizationFactors())[1], 1.16);
          });
          // TODO: review this if we change avg calculation by the median
          it("THEN combined coverage is 18.76 with nf1 == 1.16", async () => {
            // lckAC1 normalized = 10 * 1.16 = 11.6 AC0
            // combined coverage = (10.09 * 110 + 101 * 11.6) / (110 + 11.6) = 18.76
            assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "18.763157894736842105");
          });
        });
      });
    });
  });
});
