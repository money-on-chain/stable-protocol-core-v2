import { expect } from "chai";
import { ethers } from "hardhat";
import { fixtureDeployedMocCoinbase } from "../../coinbase/fixture";
import { GovernorMock, GovernorMock__factory, MocMultiCollateralGuard } from "../../../typechain";
import { CONSTANTS, ERRORS } from "../../helpers/utils";

const fixtureDeploy = fixtureDeployedMocCoinbase(1);

describe("Feature: Verify all MocMultiCollateralGuard config settings are protected by governance", () => {
  let governorMock: GovernorMock;
  let mocMultiCollateralGuard: MocMultiCollateralGuard;
  let liqParams: any;
  before(async () => {
    ({ mocMultiCollateralGuard } = await fixtureDeploy());
    const governorAddress = await mocMultiCollateralGuard.governor();
    governorMock = GovernorMock__factory.connect(governorAddress, ethers.provider.getSigner());

    const baseBucket = await mocMultiCollateralGuard.buckets(0);
    liqParams = {
      acCoinbasePriceProvider: await mocMultiCollateralGuard.acCoinbasePriceProvider(baseBucket),
      maxACtoSwapProvider: await mocMultiCollateralGuard.maxACtoSwapProvider(baseBucket),
      rtcThrld: await mocMultiCollateralGuard.rtcThrld(baseBucket),
      microLiquidationThrld: await mocMultiCollateralGuard.microLiquidationThrld(baseBucket),
      penaltyRate: await mocMultiCollateralGuard.penaltyRate(baseBucket),
      swapFee: Array((await mocMultiCollateralGuard.getBucketAmount()).toNumber()).fill(CONSTANTS.SWAP_FEE),
    };
  });

  describe("GIVEN the Governor has authorized the change", () => {
    before(async () => {
      await governorMock.setIsAuthorized(true);
    });
    describe(`WHEN add bucket is invoked`, () => {
      before(async () => {
        await mocMultiCollateralGuard.addBucket(governorMock.address, liqParams);
      });
      it("THEN the new value is assigned", async function () {
        const lastBucket = (await mocMultiCollateralGuard.getBucketAmount()).sub(1);
        expect(await mocMultiCollateralGuard.buckets(lastBucket)).to.be.equal(governorMock.address);
      });
    });
    describe(`WHEN setMaxOperPerBatch is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocMultiCollateralGuard.setMaxOperPerBatch(20);
        expect(await mocMultiCollateralGuard.maxOperPerBatch()).to.be.equal(20);
      });
    });
  });
  describe("GIVEN the Governor has not authorized the change", () => {
    let expectRevertNotAuthorized: (it: any) => any;
    before(async () => {
      await governorMock.setIsAuthorized(false);
      expectRevertNotAuthorized = it =>
        expect(it).to.be.revertedWithCustomError(mocMultiCollateralGuard, ERRORS.NOT_AUTH_CHANGER);
    });
    describe("WHEN setMaxOperPerBatch is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocMultiCollateralGuard.setMaxOperPerBatch(42));
      });
    });
    describe("WHEN registerBucket is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocMultiCollateralGuard.addBucket(governorMock.address, liqParams));
      });
    });
  });
});
