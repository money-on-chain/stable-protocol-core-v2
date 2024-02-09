import { expect } from "chai";
import { ethers, getNamedAccounts, deployments } from "hardhat";
import { BigNumber, Contract } from "ethers";
import { Address } from "hardhat-deploy/types";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { fixtureDeployedMulticollateral } from "../../multicollateral/fixture";
import { MocMultiCollateralGuard, MocQueue, MocRC20 } from "../../../typechain";
import {
  ERRORS,
  pEth,
  tpParams,
  deployAeropagusGovernor,
  deployBucket,
  deployAndAddPeggedTokens,
} from "../../helpers/utils";
import { mocFunctionsRC20 } from "../../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../../helpers/mocFunctionsCoinbase";

const deployChanger = async (mocMultiCollateralGuard: MocMultiCollateralGuard, newBucketAddress: Address) => {
  const changerFactory = await ethers.getContractFactory("AddBucketChangerTemplate");
  return changerFactory.deploy(mocMultiCollateralGuard.address, newBucketAddress);
};

describe("Feature: Governance protected RC20 Bucket addition", () => {
  async function fixture() {
    return fixtureDeployedMulticollateral(tpParams.length, tpParams);
  }
  let mocContracts: any;
  let buckets = new Array<any>(3);
  let mocFunctions = new Array<any>(3);
  let mocPeggedTokens: MocRC20[];
  let mocMultiCollateralGuard: MocMultiCollateralGuard;
  let governorMockAddress: Address;
  let governor: Contract;
  let deployer: Address;
  let pauser: Address;
  let alice: Address;
  before(async () => {
    ({ deployer, alice, pauser } = await getNamedAccounts());
    mocContracts = await loadFixture(fixture);
    mocFunctions[0] = await mocFunctionsRC20({ ...mocContracts.mocBucketContracts[0], ...mocContracts });
    mocFunctions[1] = await mocFunctionsCoinbase({ ...mocContracts.mocBucketContracts[1], ...mocContracts });

    ({ mocMultiCollateralGuard, mocBucketContracts: buckets, mocPeggedTokens } = mocContracts);
    governorMockAddress = await mocMultiCollateralGuard.governor();
    // set a real governor
    governor = await deployAeropagusGovernor(deployer);

    await Promise.all(
      [...buckets.map(it => it.mocImpl), ...mocPeggedTokens, mocMultiCollateralGuard].map(it =>
        it.changeGovernor(governor.address),
      ),
    );
    // Operate on the protocol to have some balances on it
    await Promise.all(mocFunctions.map(fncs => fncs.mintTC({ from: alice, qTC: 10, execute: false })));
    await Promise.all(mocFunctions.map(fncs => fncs.mintTP({ from: alice, qTP: 10, execute: false })));
    await mocFunctions[0].executeQueue();
  });
  describe("AND a new valid bucket is ready to be added", () => {
    let changeContract: Contract;
    let newBucketQueue: MocQueue;
    before(async () => {
      const deployedMocExpansionContract = await deployments.getOrNull("MocCARC20Expansion");
      if (!deployedMocExpansionContract) throw new Error("No MocCARC20Expansion deployed.");
      const {
        mocCARC20: newBucket,
        acToken,
        tcToken,
        mocQueue,
      } = await deployBucket({
        governorAddress: governorMockAddress, //Deploy with mock, to be able to add TPs
        mocCoreExpansionAddress: deployedMocExpansionContract.address,
        mocMultiCollateralGuardAddress: mocMultiCollateralGuard.address,
        mocVendorsAddress: mocContracts.mocVendors.address,
        feeTokenAddress: mocContracts.feeToken.address,
        feeTokenPriceProviderAddress: mocContracts.feeTokenPriceProvider.address,
      });
      newBucketQueue = mocQueue;
      await newBucketQueue.connect(await ethers.getSigner(pauser)).pause();
      // Role assignment is done on the Changer, as we are not using mocked Governor
      const assignRoles = false;
      await deployAndAddPeggedTokens(newBucket, tpParams.length, tpParams, mocPeggedTokens, assignRoles);
      // Re-assign correct governor
      await newBucket.changeGovernor(governor.address);

      changeContract = await deployChanger(mocMultiCollateralGuard, newBucket.address);
      buckets[2] = newBucket;
      mocFunctions[2] = await mocFunctionsRC20({
        mocImpl: newBucket,
        mocCollateralToken: tcToken,
        collateralAsset: acToken,
        mocPeggedTokens,
        mocMultiCollateralGuard,
        priceProviders: mocContracts.priceProviders,
      });
    });
    it("THEN trying to queue on the bucket fails as it is paused", async function () {
      await expect(mocFunctions[2].mintTC({ from: alice, qTC: 10, execute: false })).to.be.revertedWithCustomError(
        newBucketQueue,
        ERRORS.NOT_WHEN_PAUSED,
      );
    });
    describe("WHEN the governor executes the changer", () => {
      let prevBucketAmount: BigNumber;
      before(async () => {
        prevBucketAmount = await mocMultiCollateralGuard.getBucketAmount();
        await governor.executeChange(changeContract.address);
      });
      it("THEN getBucketAmount is increased", async function () {
        expect(prevBucketAmount.add(1)).to.be.equal(await mocMultiCollateralGuard.getBucketAmount());
      });
      it("THEN alice can Operate on the bucket normally", async function () {
        const prevTPBalance = await mocFunctions[0].tpBalanceOf(0, alice);
        await Promise.all(mocFunctions.map(fncs => fncs.mintTC({ from: alice, qTC: 3, execute: false })));
        await Promise.all(mocFunctions.map(fncs => fncs.mintTP({ from: alice, qTP: 2, execute: false })));
        await mocFunctions[0].executeQueue();
        expect(await mocFunctions[2].tcBalanceOf(alice)).to.be.equal(pEth(3));
        // 3 Buckets x 2 TPs = +6
        expect(await mocFunctions[0].tpBalanceOf(0, alice)).to.be.equal(prevTPBalance.add(pEth(6)));
      });
    });
  });
  describe("WHEN a changer for a duplicated bucket is settled up", () => {
    let extraChanger: Contract;
    let newBucketQueue: MocQueue;
    before(async () => {
      const deployedMocExpansionContract = await deployments.getOrNull("MocCARC20Expansion");
      if (!deployedMocExpansionContract) throw new Error("No MocCARC20Expansion deployed.");
      const { mocCARC20: newBucket, mocQueue } = await deployBucket({
        governorAddress: governorMockAddress, //Deploy with mock, to be able to add TPs
        mocCoreExpansionAddress: deployedMocExpansionContract.address,
        mocMultiCollateralGuardAddress: mocMultiCollateralGuard.address,
        mocVendorsAddress: mocContracts.mocVendors.address,
        feeTokenAddress: mocContracts.feeToken.address,
        feeTokenPriceProviderAddress: mocContracts.feeTokenPriceProvider.address,
      });
      newBucketQueue = mocQueue;
      await newBucketQueue.connect(await ethers.getSigner(pauser)).pause();
      // Role assignment is done on the Changer, as we are not using mocked Governor
      const assignRoles = false;
      await deployAndAddPeggedTokens(newBucket, tpParams.length, tpParams, mocPeggedTokens, assignRoles);
      // Re-assign correct governor
      await newBucket.changeGovernor(governor.address);

      const changeContract = await deployChanger(mocMultiCollateralGuard, newBucket.address);
      // Add bucket one time
      await governor.executeChange(changeContract.address);

      await newBucketQueue.connect(await ethers.getSigner(pauser)).pause();
      extraChanger = await deployChanger(mocMultiCollateralGuard, newBucket.address);
    });
    describe("WHEN the same bucket want to be added again", () => {
      describe("WHEN the governor tries to executes the changer", () => {
        it("THEN it fails with bucket already exists error", async function () {
          await expect(governor.executeChange(extraChanger.address)).to.be.revertedWithCustomError(
            extraChanger,
            ERRORS.BUCKET_ALREADY_EXISTS,
          );
        });
      });
    });
  });
  describe("AND a bucket with a TP not present on base bucket is ready to be added", () => {
    let changeContract: Contract;
    before(async () => {
      const deployedMocExpansionContract = await deployments.getOrNull("MocCARC20Expansion");
      if (!deployedMocExpansionContract) throw new Error("No MocCARC20Expansion deployed.");

      const { mocCARC20: newBucket, mocQueue } = await deployBucket({
        governorAddress: governorMockAddress, //Deploy with mock, to be able to add TPs
        mocMultiCollateralGuardAddress: mocMultiCollateralGuard.address,
        mocCoreExpansionAddress: deployedMocExpansionContract.address,
        mocVendorsAddress: mocContracts.mocVendors.address,
        feeTokenAddress: mocContracts.feeToken.address,
        feeTokenPriceProviderAddress: mocContracts.feeTokenPriceProvider.address,
      });
      await mocQueue.connect(await ethers.getSigner(pauser)).pause();

      // Role assignment is done on the Changer, as we are not using mocked Governor
      const assignRoles = false;
      await deployAndAddPeggedTokens(newBucket, 1, tpParams, undefined, assignRoles);
      // Re-assign correct governor
      await newBucket.changeGovernor(governor.address);
      changeContract = await deployChanger(mocMultiCollateralGuard, newBucket.address);
    });
    describe("WHEN the governor tries to executes the changer", () => {
      it("THEN it fails with tp not in base bucket error", async function () {
        await expect(governor.executeChange(changeContract.address)).to.be.revertedWithCustomError(
          changeContract,
          ERRORS.TP_NOT_IN_BASE_BUCKET,
        );
      });
    });
  });
  describe("AND a bucket with a different governor is ready to be added", () => {
    let changeContract: Contract;
    before(async () => {
      const deployedMocExpansionContract = await deployments.getOrNull("MocCARC20Expansion");
      if (!deployedMocExpansionContract) throw new Error("No MocCARC20Expansion deployed.");

      const { mocCARC20: newBucket } = await deployBucket({
        governorAddress: governorMockAddress, //Deploy with mock, to be able to add TPs
        mocMultiCollateralGuardAddress: mocMultiCollateralGuard.address,
        mocCoreExpansionAddress: deployedMocExpansionContract.address,
        mocVendorsAddress: mocContracts.mocVendors.address,
        feeTokenAddress: mocContracts.feeToken.address,
        feeTokenPriceProviderAddress: mocContracts.feeTokenPriceProvider.address,
      });

      // Role assignment is done on the Changer, as we are not using mocked Governor
      const assignRoles = false;
      await deployAndAddPeggedTokens(newBucket, tpParams.length, tpParams, mocPeggedTokens, assignRoles);
      changeContract = await deployChanger(mocMultiCollateralGuard, newBucket.address);
    });
    describe("WHEN the governor tries to executes the changer", () => {
      it("THEN it fails with Incompatible Buckets error", async function () {
        await expect(governor.executeChange(changeContract.address)).to.be.revertedWithCustomError(
          changeContract,
          ERRORS.INCOMPATIBLE_BUCKET,
        );
      });
    });
  });
});
