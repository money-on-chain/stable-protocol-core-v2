import { expect } from "chai";
import hre, { getNamedAccounts, ethers } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-chai-matchers/withArgs";
import { ContractTransaction } from "ethers";
import { Address } from "hardhat-deploy/types";
import { assertPrec } from "../helpers/assertHelper";
import { mocFunctionsRC20 } from "../helpers/mocFunctionsRC20";
import { mocFunctionsCoinbase } from "../helpers/mocFunctionsCoinbase";
import { Balance, CONSTANTS, getNetworkDeployParams, pEth, tpParams } from "../helpers/utils";
import { ERC20Mock, MocMultiCollateralGuard } from "../../typechain";
import { fixtureDeployedMulticollateral } from "./fixture";

describe("Feature: multicollateral joint Mint TC and TP operation", function () {
  let mocFunctions = new Array<any>(3);
  let buckets = new Array<any>(3);
  let tps = new Array<any>(3);
  let alicePrevACBalance = new Array<Balance>(3);
  let bucketPrevACBalance = new Array<Balance>(3);
  let feeFlowPrevACBalance = new Array<Balance>(3);
  let executionTxs = new Array<ContractTransaction>(3);
  let feeToken: ERC20Mock;
  let mocMultiCollateralGuard: MocMultiCollateralGuard;
  let alice: Address;
  let bob: Address;
  let charlie: Address;
  let vendor: Address;
  let enqueueOperations: any;
  const noVendor = CONSTANTS.ZERO_ADDRESS;
  const {
    mocAddresses: { mocFeeFlowAddress },
    queueParams: {
      execFeeParams: { mintTCandTPExecFee },
    },
  } = getNetworkDeployParams(hre);

  const bucket1TPsToAdd = [
    {
      index: 0,
      params: { ...tpParams[0], price: tpParams[0].price.div(2) },
    },
    {
      index: 1,
      params: { ...tpParams[1], price: tpParams[1].price.div(2) },
    },
  ];
  const bucket2TPsToAdd = [
    {
      index: 0,
      params: { ...tpParams[0], price: tpParams[0].price.div(3) },
    },
    {
      index: 2,
      params: { ...tpParams[2], price: tpParams[2].price.div(3) },
    },
  ];

  describe("GIVEN 3 Moc implementations", function () {
    before(async function () {
      ({ alice, bob, charlie, vendor } = await getNamedAccounts());
      const fixtureDeploy = fixtureDeployedMulticollateral(3, tpParams, 1, [bucket1TPsToAdd, bucket2TPsToAdd]);
      const mocContracts = await fixtureDeploy();
      ({ mocBucketContracts: buckets, mocPeggedTokens: tps, feeToken, mocMultiCollateralGuard } = mocContracts);
      mocFunctions[0] = await mocFunctionsRC20(buckets[0]);
      mocFunctions[1] = await mocFunctionsCoinbase(buckets[1]);
      mocFunctions[2] = await mocFunctionsRC20(buckets[2]);

      const charlieSigner = await ethers.getSigner(charlie);
      // mint FeeToken to charlie
      await Promise.all([
        feeToken.mint(charlie, pEth(10000)),
        feeToken.connect(charlieSigner).approve(buckets[0].mocImpl.address, pEth(10000)),
        feeToken.connect(charlieSigner).approve(buckets[1].mocImpl.address, pEth(10000)),
        feeToken.connect(charlieSigner).approve(buckets[2].mocImpl.address, pEth(10000)),
      ]);

      alicePrevACBalance = await Promise.all(mocFunctions.map(mocFunction => mocFunction.acBalanceOf(alice)));
      bucketPrevACBalance = await Promise.all(
        buckets.map((bucket, index) => mocFunctions[index].acBalanceOf(bucket.mocImpl.address)),
      );
      feeFlowPrevACBalance = await Promise.all(
        mocFunctions.map(mocFunction => mocFunction.acBalanceOf(mocFeeFlowAddress)),
      );

      enqueueOperations = async () => {
        await Promise.all([
          mocFunctions[0].mintTCandTP({ tp: tps[0].address, from: alice, qTP: 23500, execute: false }), // 100 AC0
          mocFunctions[1].mintTCandTP({ tp: tps[1].address, from: alice, to: bob, qTP: 525, execute: false }), // 200 AC1
          mocFunctions[2].mintTCandTP({ tp: tps[2].address, from: alice, qTP: 93458, vendor, execute: false }), // 300 AC2
          mocFunctions[0].mintTCandTP({ tp: tps[1].address, from: charlie, qTP: 525, execute: false }), // 100 AC0
          mocFunctions[1].mintTCandTP({ tp: tps[0].address, from: charlie, to: bob, qTP: 23500, execute: false }), // 200 AC1
          mocFunctions[2].mintTCandTP({ tp: tps[0].address, from: charlie, qTP: 23500, vendor, execute: false }), // 300 AC2
        ]);
      };
    });
    describe("AND alice enqueue: a mintTCandTP 23500 TP0 (100 AC0) operation on bucket 0", function () {
      describe("AND enqueue: a mintTCandTP 525 TP1 (200 AC1) operation to bob on bucket 1", function () {
        describe("AND enqueue: a mintTCandTP 93458 TP2 (300 AC1) operation via vendor on bucket 2", function () {
          describe("AND charlie enqueue: a mintTCandTP 525 TP1 (100 AC0) operation on bucket 0 having Fee Tokens", function () {
            describe("AND enqueue: a mintTCandTP 23500 TP0 (200 AC0) operation to bob on bucket 1 having Fee Tokens", function () {
              describe("AND enqueue: a mintTCandTP 23500 TP0 (300 AC0) operation via vendor on bucket 2 having Fee Tokens", function () {
                before(async function () {
                  await enqueueOperations();
                });
                describe("AND queue is executed", function () {
                  // execution fee are paid on Coinbase that is configured as Collateral on bucket 1
                  const executionFeeOnAC1 = mintTCandTPExecFee.mul(3);
                  before(async function () {
                    executionTxs = await Promise.all(mocFunctions.map(mocFunction => mocFunction.executeQueue()));
                  });
                  it("THEN alice receives 23500 TP0 and 93458 TP2", async function () {
                    assertPrec(23500, await tps[0].balanceOf(alice));
                    assertPrec(93458, await tps[2].balanceOf(alice));
                  });
                  it("THEN bob receives 23500 TP0 and 52500 TP1", async function () {
                    assertPrec(23500, await tps[0].balanceOf(bob));
                    assertPrec(525, await tps[1].balanceOf(bob));
                  });
                  it("THEN charlie receives 23500 TP0 and 52500 TP1", async function () {
                    assertPrec(23500, await tps[0].balanceOf(charlie));
                    assertPrec(525, await tps[1].balanceOf(charlie));
                  });
                  it("THEN alice receives 454.14 TC0 and 750 TC2", async function () {
                    // ctargemaTP0 = 5.541 => qTC = 23500 * 4.541 / 235 = 454.14
                    assertPrec("454.140728164497264600", await mocFunctions[0].tcBalanceOf(alice));
                    // ctargemaTP2 = 3.5 => qTC = 93458 * 2.5 / 93458 = 750
                    assertPrec("750.000000000000000001", await mocFunctions[2].tcBalanceOf(alice));
                  });
                  it("THEN bob receives 1400 TC1", async function () {
                    // ctargemaTP1 = 4 => qTC = 525 * 3 / 2.625 = 600
                    // ctargemaTP0 = 5 => qTC = 23500 * 4 / 117.5 = 800
                    assertPrec(1400, await mocFunctions[1].tcBalanceOf(bob));
                  });
                  it("THEN charlie has 316.66 TC0 and 1200 TC2", async function () {
                    // ctargemaTP1 = 4.166 => qTC = 525 * 3.166 / 5.25 = 316.66
                    assertPrec("316.666666666666666600", await mocFunctions[0].tcBalanceOf(charlie));
                    // ctargemaTP0 = 5 => qTC = 23500 * 4 / 78.33 = 1200
                    assertPrec("1200.000000000000000005", await mocFunctions[2].tcBalanceOf(charlie));
                  });
                  it("THEN bucket 0 balance increase 970.8 AC0", async function () {
                    // 454.14 TC0 + 100 TP0 + 316.66 TC0 + 100 TP0 = 970.8 Ac0
                    const bucket0Address = buckets[0].mocImpl.address;
                    const diff = (await mocFunctions[0].acBalanceOf(bucket0Address)).sub(bucketPrevACBalance[0]);
                    assertPrec("970.807394831163931200", diff);
                  });
                  it("THEN bucket 1 balance increase 1800 AC1", async function () {
                    // 600 TC1 + 200 TP1 + 800 TC1 + 200 TP0 = 1800 AC1
                    const bucket1Address = buckets[1].mocImpl.address;
                    const diff = (await mocFunctions[1].acBalanceOf(bucket1Address)).sub(bucketPrevACBalance[1]);
                    assertPrec(1800, diff);
                  });
                  it("THEN bucket 2 balance increase 2550 AC2", async function () {
                    // 750 TC2 + 300 TP2 + 1200 TC2 + 300 TP0 = 2550 AC2
                    const bucket2Address = buckets[2].mocImpl.address;
                    const diff = (await mocFunctions[2].acBalanceOf(bucket2Address)).sub(bucketPrevACBalance[2]);
                    assertPrec("2550.000000000000000007", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 44.33 AC0 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[0].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[0]);
                    assertPrec("44.331258253159781168", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 64 AC1 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[1].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[1]);
                    assertPrec(64, diff);
                  });
                  it("THEN Moc Fee Flow balance increase 84 AC2 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[2].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[2]);
                    assertPrec(84, diff);
                  });
                  it("THEN alice balance decrease 598.47 AC0 (554.14 qAC + 8% qACFee)", async function () {
                    const aliceActualACBalance = await mocFunctions[0].acBalanceOf(alice);
                    const diff = alicePrevACBalance[0].sub(aliceActualACBalance);
                    assertPrec("598.471986417657045768", diff);
                  });
                  it("THEN alice balance decrease 864 AC1 (800 qAC + 8% qACFee)", async function () {
                    const aliceActualACBalance = await mocFunctions[1].acBalanceOf(alice);
                    const diff = alicePrevACBalance[1].sub(aliceActualACBalance).sub(executionFeeOnAC1);
                    assertPrec(864, diff);
                  });
                  it("THEN alice balance decrease 1239 AC2 (1050 qAC + 8% qACFee + 10% qACVendorMarkup)", async function () {
                    const aliceActualACBalance = await mocFunctions[2].acBalanceOf(alice);
                    const diff = alicePrevACBalance[2].sub(aliceActualACBalance);
                    assertPrec("1239.000000000000000001", diff);
                  });
                  it("THEN Moc Fee Flow Fee Token balance increase 116.66 ((416.66 + 1000 + 1500) * 8%) * 50%)", async function () {
                    // 16.6 => 416.66 AC0 * 0.08 mintTCandTPFee * 0.5
                    // 40 => 1000 AC1 * 0.08 mintTCandTPFee * 0.5
                    // 60 => 1500 AC2 * 0.08 mintTCandTPFee * 0.5
                    const mocFeeFlowActualFeeTokenBalance = await feeToken.balanceOf(mocFeeFlowAddress);
                    assertPrec("116.666666666666666664", mocFeeFlowActualFeeTokenBalance);
                  });
                  it("THEN a TCandTPMinted event is emitted by bucket 0 queue", async function () {
                    // i: 0
                    // sender: alice
                    // receiver: alice
                    // qTC: 454.14 TC
                    // qTP: 23500 TP
                    // qAC: 554.14 AC + 8% for Moc Fee Flow
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      alice,
                      alice,
                      pEth("454.140728164497264600"),
                      pEth(23500),
                      pEth("598.471986417657045768"),
                      pEth("44.331258253159781168"),
                      0,
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[0])
                      .to.emit(buckets[0].mocQueue, "TCandTPMinted")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPMinted event is emitted by bucket 1 queue", async function () {
                    // i: 1
                    // sender: alice
                    // receiver: bob
                    // qTC: 600 TC
                    // qTP: 525 TP
                    // qAC: 800 AC + 8% for Moc Fee Flow
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[1].address,
                      alice,
                      bob,
                      pEth(600),
                      pEth(525),
                      pEth(864),
                      pEth(64),
                      0,
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[1])
                      .to.emit(buckets[1].mocQueue, "TCandTPMinted")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPMinted event is emitted by bucket 2 queue", async function () {
                    // i: 2
                    // sender: alice
                    // receiver: alice
                    // qTC: 750 TC
                    // qTP: 93458 TP
                    // qAC: 1050 AC + 8% for Moc Fee Flow - 10% for vendor
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 10% qAC
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[2].address,
                      alice,
                      alice,
                      pEth("750.000000000000000001"),
                      pEth(93458),
                      pEth("1239.000000000000000001"),
                      pEth(84),
                      0,
                      pEth(105),
                      0,
                      vendor,
                    ];
                    await expect(executionTxs[2])
                      .to.emit(buckets[2].mocQueue, "TCandTPMinted")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPMinted event using Fee Token is emitted by bucket 0 queue", async function () {
                    // i: 1
                    // sender: charlie
                    // receiver: charlie
                    // qTC: 316.66 TC
                    // qTP: 525 TP
                    // qAC: 416.66 AC
                    // qACfee: 0
                    // qFeeToken: 100 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[1].address,
                      charlie,
                      charlie,
                      pEth("316.666666666666666600"),
                      pEth(525),
                      pEth("416.666666666666666600"),
                      0,
                      pEth("16.666666666666666664"),
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[0])
                      .to.emit(buckets[0].mocQueue, "TCandTPMinted")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPMinted event using Fee Token is emitted by bucket 1 queue", async function () {
                    // i: 0
                    // sender: charlie
                    // receiver: bob
                    // qTC: 800 TC
                    // qTP: 23500 TP
                    // qAC: 1000 AC
                    // qACfee: 0
                    // qFeeToken: 40 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      charlie,
                      bob,
                      pEth(800),
                      pEth(23500),
                      pEth(1000),
                      0,
                      pEth(40),
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[1])
                      .to.emit(buckets[1].mocQueue, "TCandTPMinted")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPMinted event using Fee Token is emitted by bucket 2 queue", async function () {
                    // i: 0
                    // sender: charlie
                    // receiver: charlie
                    // qTC: 1200 TC
                    // qTP: 23500 TP
                    // qAC: 1500 AC
                    // qACfee: 0
                    // qFeeToken: 60 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 1500 * 10%
                    const args = [
                      tps[0].address,
                      charlie,
                      charlie,
                      pEth("1200.000000000000000005"),
                      pEth(23500),
                      pEth("1500.000000000000000006"),
                      0,
                      pEth(60),
                      0,
                      pEth(150),
                      vendor,
                    ];
                    await expect(executionTxs[2])
                      .to.emit(buckets[2].mocQueue, "TCandTPMinted")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN combined coverage is 4.53", async function () {
                    assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "4.534678991385273218");
                  });
                });
              });
            });
          });
        });
      });
    });
  });
  describe("SCENARIO: bucket 0 below combined coverage and bucket 1 above it", function () {
    describe("GIVEN 2 Moc implementations deployed with TCs and TPs ", function () {
      let tpBalanceBefore: Balance;
      let cglbAndTargetDiffBefore: Balance;
      beforeEach(async function () {
        const bucket1TPsToAdd = [
          {
            index: 0,
            params: { ...tpParams[0], ctarg: pEth(2) },
          },
          {
            index: 1,
            params: { ...tpParams[1], ctarg: pEth(8) },
          },
        ];

        ({ alice } = await getNamedAccounts());
        const fixtureDeploy = fixtureDeployedMulticollateral(2, tpParams, 0, [bucket1TPsToAdd]);
        const mocContracts = await fixtureDeploy();
        ({ mocBucketContracts: buckets, mocPeggedTokens: tps, mocMultiCollateralGuard } = mocContracts);
        mocFunctions[0] = await mocFunctionsRC20(buckets[0]);
        mocFunctions[1] = await mocFunctionsCoinbase(buckets[1]);

        // add collateral
        await Promise.all([
          mocFunctions[0].mintTC({ from: alice, qTC: 1000 }),
          mocFunctions[1].mintTC({ from: alice, qTC: 1000 }),
        ]);

        // add TPs
        await Promise.all([
          mocFunctions[0].mintTP({ tp: tps[0].address, from: alice, qTP: 47000 }),
          mocFunctions[1].mintTP({ tp: tps[0].address, from: alice, qTP: 23500 }),
          mocFunctions[0].mintTP({ tp: tps[1].address, from: alice, qTP: 52.5 }),
          mocFunctions[1].mintTP({ tp: tps[1].address, from: alice, qTP: 52.5 }),
        ]);

        tpBalanceBefore = await tps[0].balanceOf(alice);
      });
      describe("WHEN TPs prices fall on bucket 0 making combined coverage go below the target", function () {
        beforeEach(async function () {
          await buckets[0].priceProviders[tps[0].address].poke(pEth(100));
          await buckets[0].priceProviders[tps[1].address].poke(pEth(4));
          // verify that coverage is below the bucket0 target and is not operable
          expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.lessThan(
            await buckets[0].mocImpl.calcCtargemaCA(),
          );
        });
        describe("AND a mintTCandTP operation is done on bucket 0 for 1000000000 TP0", function () {
          beforeEach(async function () {
            await mocFunctions[0].mintTCandTP({ tp: tps[0].address, from: alice, qTP: 1000000000 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.lt(await tps[0].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("AND a mintTCandTP operation is done on bucket 1 for 2350000000 TP0", function () {
          beforeEach(async function () {
            await mocFunctions[1].mintTCandTP({ tp: tps[0].address, from: alice, qTP: 2350000000 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.lt(await tps[0].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("AND a mintTCandTP operation is done on bucket 0 for 40000000 TP1", function () {
          beforeEach(async function () {
            tpBalanceBefore = await tps[1].balanceOf(alice);
            await mocFunctions[0].mintTCandTP({ tp: tps[1].address, from: alice, qTP: 40000000 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.lt(await tps[1].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("AND a mintTCandTP operation is done on bucket 1 for 5250000000 TP1", function () {
          beforeEach(async function () {
            tpBalanceBefore = await tps[1].balanceOf(alice);
            await mocFunctions[1].mintTCandTP({ tp: tps[1].address, from: alice, qTP: 5250000000 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.lt(await tps[1].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("WHEN TP0 price falls on bucket 1 making combined coverage below the target", function () {
          beforeEach(async function () {
            await buckets[1].priceProviders[tps[0].address].poke(pEth(50));
            // verify that coverage is below the target and is not operable
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.lessThan(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
            cglbAndTargetDiffBefore = (await mocMultiCollateralGuard.getCombinedCtargemaCA()).sub(
              await mocMultiCollateralGuard.getCombinedCglb(),
            );
          });
          describe("AND a mintTCandTP operation is done on bucket 0 for 1000000000 TP0", function () {
            beforeEach(async function () {
              await mocFunctions[0].mintTCandTP({ tp: tps[0].address, from: alice, qTP: 1000000000 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.lt(await tps[0].balanceOf(alice));
            });
            it("THEN combined coverage is closer to combined ctargemaCA", async function () {
              const cglbAndTargetDiffAfter = (await mocMultiCollateralGuard.getCombinedCtargemaCA()).sub(
                await mocMultiCollateralGuard.getCombinedCglb(),
              );
              expect(cglbAndTargetDiffAfter).to.be.lt(cglbAndTargetDiffBefore);
            });
          });
          describe("AND a mintTCandTP operation is done on bucket 1 for 50000000 TP0", function () {
            beforeEach(async function () {
              await mocFunctions[1].mintTCandTP({ tp: tps[0].address, from: alice, qTP: 50000000 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.lt(await tps[0].balanceOf(alice));
            });
            it("THEN combined coverage is closer to combined ctargemaCA", async function () {
              const cglbAndTargetDiffAfter = (await mocMultiCollateralGuard.getCombinedCtargemaCA()).sub(
                await mocMultiCollateralGuard.getCombinedCglb(),
              );
              expect(cglbAndTargetDiffAfter).to.be.lt(cglbAndTargetDiffBefore);
            });
          });
          describe("AND a mintTCandTP operation is done on bucket 0 for 40000000 TP1", function () {
            beforeEach(async function () {
              tpBalanceBefore = await tps[1].balanceOf(alice);
              await mocFunctions[0].mintTCandTP({ tp: tps[1].address, from: alice, qTP: 40000000 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.lt(await tps[1].balanceOf(alice));
            });
            it("THEN combined coverage is closer to combined ctargemaCA", async function () {
              const cglbAndTargetDiffAfter = (await mocMultiCollateralGuard.getCombinedCtargemaCA()).sub(
                await mocMultiCollateralGuard.getCombinedCglb(),
              );
              expect(cglbAndTargetDiffAfter).to.be.lt(cglbAndTargetDiffBefore);
            });
          });
          describe("AND a mintTCandTP operation is done on bucket 1 for 5250000000 TP1", function () {
            beforeEach(async function () {
              tpBalanceBefore = await tps[1].balanceOf(alice);
              await mocFunctions[1].mintTCandTP({ tp: tps[1].address, from: alice, qTP: 5250000000 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.lt(await tps[1].balanceOf(alice));
            });
            it("THEN combined coverage is closer to combined ctargemaCA", async function () {
              const cglbAndTargetDiffAfter = (await mocMultiCollateralGuard.getCombinedCtargemaCA()).sub(
                await mocMultiCollateralGuard.getCombinedCglb(),
              );
              expect(cglbAndTargetDiffAfter).to.be.lt(cglbAndTargetDiffBefore);
            });
          });
        });
      });
    });
  });
});
