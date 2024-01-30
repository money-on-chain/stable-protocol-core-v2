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
                  it("THEN alice redeems 6648.41 TP0, 175 TP1 and 37383.2 TP2", async function () {
                    assertPrec("16851.588628762541804347", await tps[0].balanceOf(alice));
                    assertPrec(350, await tps[1].balanceOf(alice));
                    assertPrec("56074.800000000000000080", await tps[2].balanceOf(alice));
                  });
                  it("THEN charlie has 6644.84 + 6525.51 TP0 and 165.78 TP1", async function () {
                    assertPrec("33829.645807565851858317", await tps[0].balanceOf(charlie));
                    assertPrec("359.210526315789473650", await tps[1].balanceOf(charlie));
                  });
                  it("THEN bucket 0 balance decrease 259.87 AC0", async function () {
                    // 100 TC0 + (6648.41 / 235) TP0 + 100 TC0 + (165.78/ 5.25) TP1 = 259.87 AC0
                    const bucket0Address = buckets[0].mocImpl.address;
                    const diff = bucketPrevACBalance[0].sub(await mocFunctions[0].acBalanceOf(bucket0Address));
                    assertPrec("259.870059586452789640", diff);
                  });
                  it("THEN bucket 1 balance decrease 523.21 AC1", async function () {
                    // 200 TC1 + (175 / 2.625) TP1 + 200 TC1 + (6644.84 / 117.5) TP0 = 523.21 AC1
                    const bucket1Address = buckets[1].mocImpl.address;
                    const diff = bucketPrevACBalance[1].sub(await mocFunctions[1].acBalanceOf(bucket1Address));
                    assertPrec("523.218502255153768423", diff);
                  });
                  it("THEN bucket 2 balance decrease 803.3 AC2", async function () {
                    // 300 TC2 + (37383.2 / 311.52) TP2 + 300 TC2 + (6525.51 / 78.33) TP0 = 803.3 AC2
                    const bucket2Address = buckets[2].mocImpl.address;
                    const diff = bucketPrevACBalance[2].sub(await mocFunctions[2].acBalanceOf(bucket2Address));
                    assertPrec("803.304427797279749172", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 10.26 AC0 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[0].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[0]);
                    assertPrec("10.263288977442538960", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 21.33 AC1 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[1].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[1]);
                    assertPrec("21.333333333333333333", diff);
                  });
                  it("THEN Moc Fee Flow balance increase 24.09 AC2 (8% qACFee)", async function () {
                    const diff = (await mocFunctions[2].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[2]);
                    assertPrec(33.6, diff);
                  });
                  it("THEN alice balance increase 118.02 AC0 (128.29 qAC - 8% qACFee)", async function () {
                    const aliceActualACBalance = await mocFunctions[0].acBalanceOf(alice);
                    const diff = aliceActualACBalance.sub(alicePrevACBalance[0]);
                    assertPrec("118.027823240589198042", diff);
                  });
                  it("THEN alice balance decrease the redeemTCandTP execution fee on AC1, redeemed AC1 went to bob", async function () {
                    const aliceActualACBalance = await mocFunctions[1].acBalanceOf(alice);
                    const diff = alicePrevACBalance[1].sub(aliceActualACBalance);
                    assertPrec(executionFeeOnAC1, diff);
                  });
                  it("THEN alice balance increase 344.4 AC2 (420 qAC - 8% qACFee - 10% qACVendorMarkup)", async function () {
                    const aliceActualACBalance = await mocFunctions[2].acBalanceOf(alice);
                    const diff = aliceActualACBalance.sub(alicePrevACBalance[2]);
                    assertPrec(344.4, diff);
                  });
                  it("THEN bob balance increase 390 AC1 (266.66 qAC - 8% qACFee + 256.55 qAC)", async function () {
                    const bobActualACBalance = await mocFunctions[1].acBalanceOf(bob);
                    const diff = bobActualACBalance.sub(bobPrevAC1Balance);
                    assertPrec("501.885168921820435090", diff);
                  });
                  it("THEN Moc Fee Flow Fee Token balance increase 30.58 ((131.57 + 256.55 + 383.3) * 8%) * 50%)", async function () {
                    // 5.26 => 131.57 AC0 * 0.08 TCandTPRedeemFee * 0.5
                    // 10.26 => 256.55 AC1 * 0.08 TCandTPRedeemFee * 0.5
                    // 15.33 => 383.3 AC2 * 0.08 TCandTPRedeemFee * 0.5
                    const mocFeeFlowActualFeeTokenBalance = await feeToken.balanceOf(mocFeeFlowAddress);
                    assertPrec("30.857408430167516141", mocFeeFlowActualFeeTokenBalance);
                  });
                  it("THEN a TCandTPRedeemed event is emitted by bucket 0 queue", async function () {
                    // i: 0
                    // sender: alice
                    // receiver: alice
                    // qTC: 100 TC
                    // qTP: 6648.41 TP
                    // qAC: 128.29 AC - 8% for Moc Fee Flow
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      alice,
                      alice,
                      pEth(100),
                      pEth("6648.411371237458195653"),
                      pEth("118.027823240589198042"),
                      pEth("10.263288977442538960"),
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
                    // qTP: 175 TP
                    // qAC: 266.66 AC - 8% for Moc Fee Flow
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[1].address,
                      alice,
                      bob,
                      pEth(200),
                      pEth(175),
                      pEth("245.333333333333333333"),
                      pEth("21.333333333333333333"),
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
                    // qTP: 37383.19 TP
                    // qAC: 420 AC - 8% for Moc Fee Flow - 10% for vendor
                    // qACfee: %8 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 10% qAC
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[2].address,
                      alice,
                      alice,
                      pEth(300),
                      pEth("37383.199999999999999920"),
                      pEth(344.4),
                      pEth(33.6),
                      0,
                      pEth(42),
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
                    // qTP: 165.78 TP
                    // qAC: 131.57 AC
                    // qACfee: 0
                    // qFeeToken: 131.57 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[1].address,
                      charlie,
                      charlie,
                      pEth(100),
                      pEth("165.789473684210526350"),
                      pEth("131.578947368421052638"),
                      0,
                      pEth("5.263157894736842105"),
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
                    // qTP: 6644.84 TP
                    // qAC: 256.55 AC
                    // qACfee: 0
                    // qFeeToken: 256.55 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      charlie,
                      bob,
                      pEth(200),
                      pEth("6644.840681647234456514"),
                      pEth("256.551835588487101757"),
                      0,
                      pEth("10.262073423539484070"),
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
                    // qTP: 6525.51 TP
                    // qAC: 383.3 AC
                    // qACfee: 0
                    // qFeeToken: 383.3 (0.8% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 383.3 * 10%
                    console.log((await executionTxs[2].wait()).events);

                    const args = [
                      tps[0].address,
                      charlie,
                      charlie,
                      pEth(300),
                      pEth("6525.513510786913685169"),
                      pEth("383.304427797279749172"),
                      0,
                      pEth("15.332177111891189966"),
                      0,
                      pEth("38.330442779727974917"),
                      vendor,
                    ];
                    await expect(executionTxs[2])
                      .to.emit(buckets[2].mocQueue, "TCandTPRedeemed")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN combined coverage is 892.2", async function () {
                    assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "892.209731064004487427");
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
      describe("WHEN TPs prices fall on bucket 0 making combined coverage go below the target", function () {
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
