import { expect } from "chai";
import hre, { ethers, getNamedAccounts } from "hardhat";
import { Address } from "hardhat-deploy/types";
import { fixtureDeployedMocCoinbase } from "../../coinbase/fixture";
import { GovernorMock, GovernorMock__factory, MocCACoinbase } from "../../../typechain";
import { ERRORS, getNetworkDeployParams, timedDescribe } from "../../helpers/utils";

const fixtureDeploy = fixtureDeployedMocCoinbase(1);

timedDescribe("Feature: Verify all MocCore config settings are protected by governance", () => {
  let mocProxy: MocCACoinbase;
  let governorMock: GovernorMock;
  let mockAddress: Address;
  let pauser: Address;
  const { feeParams } = getNetworkDeployParams(hre);
  let expectOperationsFee: (expectedFees: any) => any;

  before(async () => {
    ({ mocImpl: mocProxy } = await fixtureDeploy());
    const governorAddress = await mocProxy.governor();
    const [signer] = await ethers.getSigners();
    governorMock = GovernorMock__factory.connect(governorAddress, signer);
    mockAddress = governorAddress;
    ({ alice: pauser } = await getNamedAccounts());
    await mocProxy.setPauser(pauser);

    expectOperationsFee = async (expectedFees: any) => {
      const [
        feeRetainer,
        feeTokenPct,
        tcMintFee,
        tcRedeemFee,
        swapTCforTPFee,
        swapTPforTCFee,
        swapTPforTPFee,
        mintTCandTPFee,
        redeemTCandTPFee,
      ] = await Promise.all([
        mocProxy.feeRetainer(),
        mocProxy.feeTokenPct(),
        mocProxy.tcMintFee(),
        mocProxy.tcRedeemFee(),
        mocProxy.swapTCforTPFee(),
        mocProxy.swapTPforTCFee(),
        mocProxy.swapTPforTPFee(),
        mocProxy.mintTCandTPFee(),
        mocProxy.redeemTCandTPFee(),
      ]);

      const feeParams = {
        feeRetainer,
        feeTokenPct,
        tcMintFee,
        tcRedeemFee,
        swapTCforTPFee,
        swapTPforTCFee,
        swapTPforTPFee,
        mintTCandTPFee,
        redeemTCandTPFee,
      };

      expect(expectedFees).to.be.eq(feeParams);
    };
  });

  describe("GIVEN the Governor has authorized the change", () => {
    before(async () => {
      await governorMock.setIsAuthorized(true);
    });
    // MocEma
    describe(`WHEN setEmaCalculationTimeSpan is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setEmaCalculationTimeSpan(40);
        expect(await mocProxy.emaCalculationTimeSpan()).to.be.equal(40);
      });
    });
    // MocSettlement
    describe(`WHEN setSettlementTimeSpan is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setSettlementTimeSpan(41);
        expect(await mocProxy.settlementTimeSpan()).to.be.equal(41);
      });
    });
    // MocBaseBucket
    describe(`WHEN setOperationsFee is invoked`, () => {
      Object.entries(feeParams).forEach(([key]) => {
        describe(`AND setOperationsFee is invoked to update ${key}`, () => {
          it(`THEN only ${key} is updated`, async function () {
            const feeParamsToUpdate = Object.assign({}, feeParams, { [key]: 42 });
            await mocProxy.setOperationsFee(feeParamsToUpdate);
            expectOperationsFee(feeParamsToUpdate);
          });
        });
      });
    });
    describe(`WHEN setMocFeeFlowAddress is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setMocFeeFlowAddress(mockAddress);
        expect(await mocProxy.mocFeeFlowAddress()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setMocAppreciationBeneficiaryAddress is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setMocAppreciationBeneficiaryAddress(mockAddress);
        expect(await mocProxy.mocAppreciationBeneficiaryAddress()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setFeeTokenAddress is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setFeeTokenAddress(mockAddress);
        expect(await mocProxy.feeToken()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setFeeTokenPriceProviderAddress is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setFeeTokenPriceProviderAddress(mockAddress);
        expect(await mocProxy.feeTokenPriceProvider()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setProtThrld is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setProtThrld(45);
        expect(await mocProxy.protThrld()).to.be.equal(45);
      });
    });
    describe(`WHEN setLiqThrld is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setLiqThrld(46);
        expect(await mocProxy.liqThrld()).to.be.equal(46);
      });
    });
    describe(`WHEN setLiqEnable is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setLiqEnabled(true);
        expect(await mocProxy.liqEnabled()).to.be.equal(true);
      });
    });
    describe(`WHEN setSuccessFee is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setSuccessFee(47);
        expect(await mocProxy.successFee()).to.be.equal(47);
      });
    });
    describe(`WHEN setAppreciationFactor is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setAppreciationFactor(48);
        expect(await mocProxy.appreciationFactor()).to.be.equal(48);
      });
    });
    describe(`WHEN setTCInterestCollectorAddress is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setTCInterestCollectorAddress(mockAddress);
        expect(await mocProxy.tcInterestCollectorAddress()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setTCInterestRate is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setTCInterestRate(51);
        expect(await mocProxy.tcInterestRate()).to.be.equal(51);
      });
    });
    describe(`WHEN setTCInterestPaymentTimeSpan is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setTCInterestPaymentTimeSpan(52);
        expect(await mocProxy.tcInterestPaymentTimeSpan()).to.be.equal(52);
      });
    });
    describe(`WHEN setMocVendors is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setMocVendors(mockAddress);
        expect(await mocProxy.mocVendors()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setMaxAbsoluteOpProviderAddress is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setMaxAbsoluteOpProviderAddress(mockAddress);
        expect(await mocProxy.maxAbsoluteOpProvider()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setMaxOpDiffProviderAddress is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setMaxOpDiffProviderAddress(mockAddress);
        expect(await mocProxy.maxOpDiffProvider()).to.be.equal(mockAddress);
      });
    });
    describe(`WHEN setDecayTimeSpan is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setDecayTimeSpan(53);
        expect(await mocProxy.decayTimeSpan()).to.be.equal(53);
      });
    });
    describe(`WHEN setTransferMaxGas is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setTransferMaxGas(54);
        expect(await mocProxy.transferMaxGas()).to.be.equal(54);
      });
    });
    describe(`WHEN setMocQueue is invoked`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.setMocQueue(mockAddress);
        expect(await mocProxy.mocQueue()).to.be.equal(mockAddress);
      });
    });
  });
  describe("GIVEN the Governor has not authorized the change", () => {
    let expectRevertNotAuthorized: (it: any) => any;
    before(async () => {
      await governorMock.setIsAuthorized(false);
      expectRevertNotAuthorized = it => expect(it).to.be.revertedWithCustomError(mocProxy, ERRORS.NOT_AUTH_CHANGER);
    });
    describe("WHEN setEmaCalculationTimeSpan is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setEmaCalculationTimeSpan(42));
      });
    });
    describe("WHEN setSettlementTimeSpan is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setSettlementTimeSpan(42));
      });
    });
    describe("WHEN setOperationsFee is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setOperationsFee(feeParams));
      });
    });
    describe("WHEN setMocFeeFlowAddress is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setMocFeeFlowAddress(mockAddress));
      });
    });
    describe("WHEN setMocAppreciationBeneficiaryAddress is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setMocAppreciationBeneficiaryAddress(mockAddress));
      });
    });
    describe("WHEN setFeeTokenAddress is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setFeeTokenAddress(mockAddress));
      });
    });
    describe("WHEN setFeeTokenPriceProviderAddress is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setFeeTokenPriceProviderAddress(mockAddress));
      });
    });
    describe("WHEN setProtThrld is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setProtThrld(42));
      });
    });
    describe("WHEN setLiqThrld is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setLiqThrld(42));
      });
    });
    describe("WHEN setSuccessFee is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setSuccessFee(42));
      });
    });
    describe("WHEN setAppreciationFactor is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setAppreciationFactor(42));
      });
    });
    describe("WHEN makeUnstoppable is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.makeUnstoppable());
      });
    });
    describe("WHEN makeStoppable is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.makeStoppable());
      });
    });
    describe("WHEN setPauser is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setPauser(mockAddress));
      });
    });
    describe("WHEN setLiqEnable is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setLiqEnabled(true));
      });
    });
    describe(`WHEN setLiqEnable is invoked by the pauser`, () => {
      it("THEN the new value is assigned", async function () {
        await mocProxy.connect(await ethers.getSigner(pauser)).setLiqEnabled(true);
        expect(await mocProxy.liqEnabled()).to.be.equal(true);
      });
    });
    describe("WHEN setTCInterestCollectorAddress is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setTCInterestCollectorAddress(mockAddress));
      });
    });
    describe("WHEN setTCInterestRate is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setTCInterestRate(42));
      });
    });
    describe("WHEN setTCInterestPaymentTimeSpan is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setTCInterestPaymentTimeSpan(42));
      });
    });
    describe("WHEN setMocVendors is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setMocVendors(mockAddress));
      });
    });
    describe("WHEN setMocCoreExpansion is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setMocCoreExpansion(mockAddress));
      });
    });
    describe("WHEN setMaxAbsoluteOpProviderAddress is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setMaxAbsoluteOpProviderAddress(mockAddress));
      });
    });
    describe("WHEN setMaxOpDiffProviderAddress is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setMaxOpDiffProviderAddress(mockAddress));
      });
    });
    describe("WHEN setDecayTimeSpan is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setDecayTimeSpan(42));
      });
    });
    describe("WHEN setTransferMaxGas is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setTransferMaxGas(42));
      });
    });
    describe("WHEN setMocQueue is invoked", () => {
      it("THEN it fails, as it's protected by onlyAuthorizedChanger", async function () {
        await expectRevertNotAuthorized(mocProxy.setMocQueue(mockAddress));
      });
    });
  });
});
