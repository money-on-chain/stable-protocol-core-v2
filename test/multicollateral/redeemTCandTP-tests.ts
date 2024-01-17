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

describe("Feature: multicollateral joint redeem TC and TP operation", function () {
  let mocFunctions = new Array<any>(3);
  let buckets = new Array<any>(3);
  let tps = new Array<any>(3);
  let alicePrevACBalance = new Array<Balance>(3);
  let bucketPrevACBalance = new Array<Balance>(3);
  let feeFlowPrevACBalance = new Array<Balance>(3);
  let bobPrevAC1Balance: Balance;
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
      execFeeParams: { redeemTCandTPExecFee },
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

  describe("GIVEN 3 Moc implementations deployed with TCs and TPs minted to alice and charlie", function () {
    before(async function () {
      ({ alice, bob, charlie, vendor } = await getNamedAccounts());
      const fixtureDeploy = fixtureDeployedMulticollateral(3, tpParams, 1, [bucket1TPsToAdd, bucket2TPsToAdd]);
      const mocContracts = await fixtureDeploy();
      ({ mocBucketContracts: buckets, mocPeggedTokens: tps, feeToken, mocMultiCollateralGuard } = mocContracts);
      mocFunctions[0] = await mocFunctionsRC20(buckets[0]);
      mocFunctions[1] = await mocFunctionsCoinbase(buckets[1]);
      mocFunctions[2] = await mocFunctionsRC20(buckets[2]);

      // add TCs to alice and charlie
      await Promise.all([
        mocFunctions[0].mintTC({ from: alice, qTC: 100000 }),
        mocFunctions[1].mintTC({ from: alice, qTC: 100000 }),
        mocFunctions[2].mintTC({ from: alice, qTC: 100000 }),
        mocFunctions[0].mintTC({ from: charlie, qTC: 100000 }),
        mocFunctions[1].mintTC({ from: charlie, qTC: 100000 }),
        mocFunctions[2].mintTC({ from: charlie, qTC: 100000 }),
      ]);

      // add TPs to alice and charlie
      await Promise.all([
        mocFunctions[0].mintTP({ tp: tps[0].address, from: alice, qTP: 23500 }), // 100 AC0
        mocFunctions[1].mintTP({ tp: tps[1].address, from: alice, qTP: 525 }), // 200 AC1
        mocFunctions[2].mintTP({ tp: tps[2].address, from: alice, qTP: 93458 }), // 300 AC2
        mocFunctions[0].mintTP({ tp: tps[1].address, from: charlie, qTP: 525 }), // 100 AC0
        mocFunctions[1].mintTP({ tp: tps[0].address, from: charlie, qTP: 23500 }), // 200 AC1
        mocFunctions[2].mintTP({ tp: tps[0].address, from: charlie, qTP: 23500 }), // 300 AC2
      ]);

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
      bobPrevAC1Balance = await mocFunctions[1].acBalanceOf(bob);

      enqueueOperations = async () => {
        await Promise.all([
          mocFunctions[0].redeemTCandTP({ tp: tps[0], from: alice, qTC: 100, qTP: 23500, execute: false }), // 100 AC0
          mocFunctions[1].redeemTCandTP({ tp: tps[1], from: alice, to: bob, qTC: 200, qTP: 525, execute: false }), // 200 AC1
          mocFunctions[2].redeemTCandTP({ tp: tps[2], from: alice, qTC: 300, qTP: 93458, vendor, execute: false }), // 300 AC2
          mocFunctions[0].redeemTCandTP({ tp: tps[1], from: charlie, qTC: 100, qTP: 525, execute: false }), // 100 AC0
          mocFunctions[1].redeemTCandTP({ tp: tps[0], from: charlie, to: bob, qTP: 23500, qTC: 200, execute: false }), // 200 AC1
          mocFunctions[2].redeemTCandTP({ tp: tps[0], from: charlie, qTC: 300, qTP: 23500, vendor, execute: false }), // 300 AC2
        ]);
      };
    });
    describe("AND alice enqueue: a redeemTCandTP 100 TC0 (100 AC0) operation on bucket 0", function () {
      describe("AND enqueue: a redeemTCandTP 200 TC1 (200 AC1) operation to bob on bucket 1", function () {
        describe("AND enqueue: a redeemTCandTP 300 TC2 (300 AC1) operation via vendor on bucket 2", function () {
          describe("AND charlie enqueue: a redeemTCandTP 100 TC0 (100 AC0) operation on bucket 0 having Fee Tokens", function () {
            describe("AND enqueue: a redeemTCandTP 200 TC1 (200 AC0) operation to bob on bucket 1 having Fee Tokens", function () {
              describe("AND enqueue: a redeemTCandTP 300 TC2 (300 AC0) operation via vendor on bucket 2 having Fee Tokens", function () {
                before(async function () {
                  await enqueueOperations();
                });
                describe("AND queue is executed", function () {
                  // execution fee are paid on Coinbase that is configured as Collateral on bucket 1
                  const executionFeeOnAC1 = redeemTCandTPExecFee.mul(3);
                  before(async function () {
                    executionTxs = await Promise.all(mocFunctions.map(mocFunction => mocFunction.executeQueue()));
                  });
                  it("THEN alice redeems 100 TC0, 200 TC1 and 300 TC2", async function () {
                    assertPrec(99900, await mocFunctions[0].tcBalanceOf(alice));
                    assertPrec(99800, await mocFunctions[1].tcBalanceOf(alice));
                    assertPrec(99700, await mocFunctions[2].tcBalanceOf(alice));
                  });
                  it("THEN charlie redeems 100 TC0, 200 TC1 and 300 TC2", async function () {
                    assertPrec(99900, await mocFunctions[0].tcBalanceOf(charlie));
                    assertPrec(99800, await mocFunctions[1].tcBalanceOf(charlie));
                    assertPrec(99700, await mocFunctions[2].tcBalanceOf(charlie));
                  });
                  it("THEN alice redeems 19.94 TP0, 1.225 TP1 and 364.48 TP2", async function () {
                    assertPrec("23480.056871521143141980", await tps[0].balanceOf(alice));
                    assertPrec(523.775, await tps[1].balanceOf(alice));
                    assertPrec("93093.513800000000000001", await tps[2].balanceOf(alice));
                  });
                  it("THEN charlie has 41.12 + 57.28 TP0 and 0.63 TP1", async function () {
                    assertPrec("46901.593750000000000007", await tps[0].balanceOf(charlie));
                    assertPrec("524.361041238495219373", await tps[1].balanceOf(charlie));
                  });
                  it("THEN bucket 0 balance decrease 200.2 AC0", async function () {
                    // 100 TC0 + (19.94 / 235) TP0 + 100 TC0 + (0.63 / 5.25) TP1 = 200.2 AC0
                    const bucket0Address = buckets[0].mocImpl.address;
                    const diff = bucketPrevACBalance[0].sub(await mocFunctions[0].acBalanceOf(bucket0Address));
                    assertPrec("200.206570807268589220", diff);
                  });
                  it("THEN bucket 1 balance decrease 400.81 AC1", async function () {
                    // 200 TC1 + (1.225 / 2.625) TP1 + 200 TC1 + (41.12 / 117.5) TP0 = 400.8 AC1
                    const bucket1Address = buckets[1].mocImpl.address;
                    const diff = bucketPrevACBalance[1].sub(await mocFunctions[1].acBalanceOf(bucket1Address));
                    assertPrec("400.816666666666666665", diff);
                  });
                  it("THEN bucket 2 balance decrease 601.9 AC2", async function () {
                    // 300 TC2 + (364.48 / 311.52) TP2 + 300 TC2 + (57.28 / 78.33) TP0 = 601.9 AC2
                    const bucket2Address = buckets[2].mocImpl.address;
                    const diff = bucketPrevACBalance[2].sub(await mocFunctions[2].acBalanceOf(bucket2Address));
                    assertPrec("601.901249999999999998", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 8 AC0 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[0].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[0]);
                    assertPrec("8.006789150120461909", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 16.03 AC1 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[1].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[1]);
                    assertPrec("16.037333333333333333", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 24.09 AC2 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[2].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[2]);
                    assertPrec("24.093599999999999999", diff);
                  });
                  it("THEN alice balance increase 92.07 AC0 (100 qAC - 8% qACFee)", async function () {
                    const aliceActualACBalance = await mocFunctions[0].acBalanceOf(alice);
                    const diff = aliceActualACBalance.sub(alicePrevACBalance[0]);
                    assertPrec("92.078075226385311954", diff);
                  });
                  it("THEN alice balance decrease the redeemTCandTP execution fee on AC1, redeemed AC1 went to bob", async function () {
                    const aliceActualACBalance = await mocFunctions[1].acBalanceOf(alice);
                    const diff = alicePrevACBalance[1].sub(aliceActualACBalance);
                    assertPrec(executionFeeOnAC1, diff);
                  });
                  it("THEN alice balance increase 246.95 AC2 (300 qAC - 5% qACFee - 10% qACVendorMarkup)", async function () {
                    const aliceActualACBalance = await mocFunctions[2].acBalanceOf(alice);
                    const diff = aliceActualACBalance.sub(alicePrevACBalance[2]);
                    assertPrec("246.959400000000000001", diff);
                  });
                  it("THEN bob balance increase 390 AC1 (200 qAC - 8% qACFee + 200 qAC)", async function () {
                    const bobActualACBalance = await mocFunctions[1].acBalanceOf(bob);
                    const diff = bobActualACBalance.sub(bobPrevAC1Balance);
                    assertPrec("384.779333333333333332", diff);
                  });
                  it("THEN Moc Fee Flow Fee Token balance increase 24.04 ((100 + 200 + 300) * 8%) * 50%)", async function () {
                    // 2.5 => 100 AC0 * 0.08 TCandTPRedeemFee * 0.5
                    // 5 => 200 AC1 * 0.08 TCandTPRedeemFee * 0.5
                    // 7.5 => 300 AC2 * 0.08 TCandTPRedeemFee * 0.5
                    const mocFeeFlowActualFeeTokenBalance = await feeToken.balanceOf(mocFeeFlowAddress);
                    assertPrec("24.048118257230512612", mocFeeFlowActualFeeTokenBalance);
                  });
                  it("THEN a TCandTPRedeemed event is emitted by bucket 0 queue", async function () {
                    // i: 0
                    // sender: alice
                    // receiver: alice
                    // qTC: 100 TC
                    // qTP: 19.94 TP
                    // qAC: 100.08 AC - 8% for Moc Fee Flow
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      alice,
                      alice,
                      pEth(100),
                      pEth("19.943128478856858020"),
                      pEth("92.078075226385311954"),
                      pEth("8.006789150120461909"),
                      0,
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[0])
                      .to.emit(buckets[0].mocQueue, "TCandTPRedeemed")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPRedeemed event is emitted by bucket 1 queue", async function () {
                    // i: 1
                    // sender: alice
                    // receiver: bob
                    // qTC: 200 TC
                    // qTP: 1.225 TP
                    // qAC: 200.46 AC - 8% for Moc Fee Flow
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0

                    const args = [
                      tps[1].address,
                      alice,
                      bob,
                      pEth(200),
                      pEth(1.225),
                      pEth("184.429333333333333333"),
                      pEth("16.037333333333333333"),
                      0,
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[1])
                      .to.emit(buckets[1].mocQueue, "TCandTPRedeemed")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPRedeemed event is emitted by bucket 2 queue", async function () {
                    // i: 2
                    // sender: alice
                    // receiver: alice
                    // qTC: 300 TC
                    // qTP: 364.48 TP
                    // qAC: 301.15 AC - 8% for Moc Fee Flow - 10% for vendor
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 10% qAC
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[2].address,
                      alice,
                      alice,
                      pEth(300),
                      pEth("364.486199999999999999"),
                      pEth("246.959400000000000001"),
                      pEth("24.093599999999999999"),
                      0,
                      pEth("30.116999999999999999"),
                      0,
                      vendor,
                    ];
                    await expect(executionTxs[2])
                      .to.emit(buckets[2].mocQueue, "TCandTPRedeemed")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPRedeemed event using Fee Token is emitted by bucket 0 queue", async function () {
                    // i: 1
                    // sender: charlie
                    // receiver: charlie
                    // qTC: 100 TC
                    // qTP: 0.63 TP
                    // qAC: 100.121 AC
                    // qACfee: 0
                    // qFeeToken: 100 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[1].address,
                      charlie,
                      charlie,
                      pEth(100),
                      pEth("0.638958761504780627"),
                      pEth("100.121706430762815357"),
                      0,
                      pEth("4.004868257230512614"),
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[0])
                      .to.emit(buckets[0].mocQueue, "TCandTPRedeemed")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPRedeemed event using Fee Token is emitted by bucket 1 queue", async function () {
                    // i: 0
                    // sender: charlie
                    // receiver: bob
                    // qTC: 200 TC
                    // qTP: 41.12 TP
                    // qAC: 200.34 AC
                    // qACfee: 0
                    // qFeeToken: 200 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      charlie,
                      bob,
                      pEth(200),
                      pEth("41.124999999999999999"),
                      pEth("200.349999999999999999"),
                      0,
                      pEth("8.013999999999999999"),
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[1])
                      .to.emit(buckets[1].mocQueue, "TCandTPRedeemed")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TCandTPRedeemed event using Fee Token is emitted by bucket 2 queue", async function () {
                    // i: 0
                    // sender: charlie
                    // receiver: charlie
                    // qTC: 300 TC
                    // qTP: 57.28 TP
                    // qAC: 300.73 AC
                    // qACfee: 0
                    // qFeeToken: 300.73 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 300.73 * 10%
                    const args = [
                      tps[0].address,
                      charlie,
                      charlie,
                      pEth(300),
                      pEth("57.281249999999999994"),
                      pEth("300.731249999999999999"),
                      0,
                      pEth("12.029249999999999999"),
                      0,
                      pEth("30.073124999999999999"),
                      vendor,
                    ];
                    await expect(executionTxs[2])
                      .to.emit(buckets[2].mocQueue, "TCandTPRedeemed")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN combined coverage is 612.38", async function () {
                    assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "612.383455249265286742");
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
      let combCoverageBefore: Balance;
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
      });
      describe("WHEN TPs prices fall on bucket 0 making combined coverage goes below the target", function () {
        beforeEach(async function () {
          await buckets[0].priceProviders[tps[0].address].poke(pEth(100));
          await buckets[0].priceProviders[tps[1].address].poke(pEth(4));
          // verify that coverage is below the bucket0 target and is not operable
          expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.lessThan(
            await buckets[0].mocImpl.calcCtargemaCA(),
          );
        });
        describe("AND a redeemTCandTP operation is done on bucket 0 for max amount of TP0 (redeem at local cglb)", function () {
          beforeEach(async function () {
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
          beforeEach(async function () {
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
          beforeEach(async function () {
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
          beforeEach(async function () {
            await buckets[1].priceProviders[tps[0].address].poke(pEth(50));
          });
          describe("AND a redeemTCandTP operation is done on bucket 0 for max amount of TP0(redeem at comb cglb)", function () {
            beforeEach(async function () {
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
            beforeEach(async function () {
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
            beforeEach(async function () {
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
