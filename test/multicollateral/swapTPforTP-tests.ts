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

describe("Feature: multicollateral swap Pegged Token for another Pegged Token", function () {
  let mocFunctions = new Array<any>(3);
  let buckets = new Array<any>(3);
  let tps = new Array<any>(3);
  let alicePrevACBalance = new Array<Balance>(3);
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
      execFeeParams: { swapTPforTPExecFee },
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
      feeFlowPrevACBalance = await Promise.all(
        mocFunctions.map(mocFunction => mocFunction.acBalanceOf(mocFeeFlowAddress)),
      );
      const aliceCommonParams = { from: alice, execute: false };
      const charlieCommonParams = { from: charlie, execute: false };
      enqueueOperations = async () => {
        await Promise.all([
          mocFunctions[0].swapTPforTP({ tpFrom: tps[0], tpTo: tps[1], qTP: 2350, ...aliceCommonParams }), // 10 AC0
          mocFunctions[1].swapTPforTP({ tpFrom: tps[1], tpTo: tps[0], to: bob, qTP: 52.5, ...aliceCommonParams }), // 20 AC1
          mocFunctions[2].swapTPforTP({ tpFrom: tps[2], tpTo: tps[0], qTP: 9345.8, vendor, ...aliceCommonParams }), // 30 AC2
          mocFunctions[0].swapTPforTP({ tpFrom: tps[1], tpTo: tps[0], qTP: 52.5, ...charlieCommonParams }), // 10 AC0
          mocFunctions[1].swapTPforTP({ tpFrom: tps[0], tpTo: tps[1], to: bob, qTP: 2350, ...charlieCommonParams }), // 20 AC1
          mocFunctions[2].swapTPforTP({ tpFrom: tps[0], tpTo: tps[2], qTP: 2350, vendor, ...charlieCommonParams }), // 30 AC2
        ]);
      };
    });
    describe("AND alice enqueue: a swapTPforTP 2350 TP0 for TP1 (10 AC0) operation on bucket 0", function () {
      describe("AND enqueue: a swapTPforTP 52.5 TP1 for TP0 (20 AC1) operation to bob on bucket 1", function () {
        describe("AND enqueue: a swapTPforTP 9345.8 TP2 for TP0 (30 AC2) operation via vendor on bucket 2", function () {
          describe("AND charlie enqueue: a swapTPforTP 52.5 TP1 for TP0 (10 AC0) operation on bucket 0 having Fee Tokens", function () {
            describe("AND enqueue: a swapTPforTP 2350 TP0 for TP1 (20 AC1) operation to bob on bucket 1 having Fee Tokens", function () {
              describe("AND enqueue: a swapTPforTP 2350 TP0 for TP2 (30 AC2) operation via vendor on bucket 2 having Fee Tokens", function () {
                before(async function () {
                  await enqueueOperations();
                });
                describe("AND queue is executed", function () {
                  // execution fee are paid on Coinbase that is configured as Collateral on bucket 1
                  const executionFeeOnAC1 = swapTPforTPExecFee.mul(3);
                  before(async function () {
                    executionTxs = await Promise.all(mocFunctions.map(mocFunction => mocFunction.executeQueue()));
                  });
                  it("THEN Moc Fee Flow balance increase 0.1 AC0 (1% qACFee)", async function () {
                    const diff = (await mocFunctions[0].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[0]);
                    assertPrec(0.1, diff);
                  });
                  it("THEN Moc Fee Flow balance increase 0.2 AC1 (2% qACFee)", async function () {
                    const diff = (await mocFunctions[1].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[1]);
                    assertPrec(0.2, diff);
                  });
                  it("THEN Moc Fee Flow balance increase 0.3 AC2 (1% qACFee)", async function () {
                    const diff = (await mocFunctions[2].acBalanceOf(mocFeeFlowAddress)).sub(feeFlowPrevACBalance[2]);
                    assertPrec(0.3, diff);
                  });
                  it("THEN alice balance decrease 0.1 AC0 (1% qACFee)", async function () {
                    const aliceActualACBalance = await mocFunctions[0].acBalanceOf(alice);
                    const diff = alicePrevACBalance[0].sub(aliceActualACBalance);
                    assertPrec(0.1, diff);
                  });
                  it("THEN alice balance decrease 0.2 AC1 (1% qACFee)", async function () {
                    const aliceActualACBalance = await mocFunctions[1].acBalanceOf(alice);
                    const diff = alicePrevACBalance[1].sub(aliceActualACBalance).sub(executionFeeOnAC1);
                    assertPrec(0.2, diff);
                  });
                  it("THEN alice balance decrease 3.3 AC2 (1% qACFee + 10% qACVendorMarkup)", async function () {
                    const aliceActualACBalance = await mocFunctions[2].acBalanceOf(alice);
                    const diff = alicePrevACBalance[2].sub(aliceActualACBalance);
                    assertPrec(3.3, diff);
                  });
                  it("THEN Moc Fee Flow Fee Token balance increase 0.3 ((10 + 20 + 30) * 1%) * 50%)", async function () {
                    // 0.05 => 100 AC0 * 0.01 swapTPforTPFee * 0.5
                    // 0.1 => 200 AC1 * 0.01 swapTPforTPFee * 0.5
                    // 0.15 => 300 AC2 * 0.01 swapTPforTPFee * 0.5
                    const mocFeeFlowActualFeeTokenBalance = await feeToken.balanceOf(mocFeeFlowAddress);
                    assertPrec(0.3, mocFeeFlowActualFeeTokenBalance);
                  });
                  it("THEN a TPSwappedForTP event is emitted by bucket 0 queue", async function () {
                    // iFrom: 0
                    // iTo: 1
                    // sender: alice
                    // receiver: alice
                    // qTPFrom: 2350 TP
                    // qTPTo: 52.5 TP
                    // qACfee: %1 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      tps[1].address,
                      alice,
                      alice,
                      pEth(2350),
                      pEth(52.5),
                      pEth(0.1),
                      0,
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[0])
                      .to.emit(buckets[0].mocQueue, "TPSwappedForTP")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TPSwappedForTP event is emitted by bucket 1 queue", async function () {
                    // iFrom: 1
                    // iTo: 0
                    // sender: alice
                    // receiver: bob
                    // qTPFrom: 52.5 TP
                    // qTPTo: 2350 TP
                    // qACfee: %1 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[1].address,
                      tps[0].address,
                      alice,
                      bob,
                      pEth(52.5),
                      pEth(2350),
                      pEth(0.2),
                      0,
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[1])
                      .to.emit(buckets[1].mocQueue, "TPSwappedForTP")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TPSwappedForTP event is emitted by bucket 2 queue", async function () {
                    // iFrom: 2
                    // iTo: 0
                    // sender: alice
                    // receiver: alice
                    // qTPFrom: 9345.8 TP
                    // qTPTo: 2350 TP
                    // qACfee: %1 AC
                    // qFeeToken: 0
                    // qACVendorMarkup: 10% qAC
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[2].address,
                      tps[0].address,
                      alice,
                      alice,
                      pEth(9345.8),
                      pEth("2349.999999999999999995"),
                      pEth(0.3),
                      0,
                      pEth(3),
                      0,
                      vendor,
                    ];
                    await expect(executionTxs[2])
                      .to.emit(buckets[2].mocQueue, "TPSwappedForTP")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TPSwappedForTP event using Fee Token is emitted by bucket 0 queue", async function () {
                    // iFrom: 1
                    // iTo: 0
                    // sender: charlie
                    // receiver: charlie
                    // qTPFrom: 52.5 TP
                    // qTPTo: 2350 TC
                    // qACfee: 0
                    // qFeeToken: 10 (0.1% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[1].address,
                      tps[0].address,
                      charlie,
                      charlie,
                      pEth(52.5),
                      pEth(2350),
                      0,
                      pEth(0.05),
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[0])
                      .to.emit(buckets[0].mocQueue, "TPSwappedForTP")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TPSwappedForTP event using Fee Token is emitted by bucket 1 queue", async function () {
                    // iFrom: 0
                    // iTo: 1
                    // sender: charlie
                    // receiver: bob
                    // qTPFrom: 2350 TP
                    // qTPTo: 52.5 TP
                    // qACfee: 0
                    // qFeeToken: 20 (0.1% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 0
                    const args = [
                      tps[0].address,
                      tps[1].address,
                      charlie,
                      bob,
                      pEth(2350),
                      pEth(52.5),
                      0,
                      pEth(0.1),
                      0,
                      0,
                      noVendor,
                    ];
                    await expect(executionTxs[1])
                      .to.emit(buckets[1].mocQueue, "TPSwappedForTP")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN a TPSwappedForTP event using Fee Token is emitted by bucket 2 queue", async function () {
                    // iFrom: 0
                    // iTo: 2
                    // sender: charlie
                    // receiver: charlie
                    // qTPFrom: 2350 TP
                    // qTPto: 9345.8 TP
                    // qACfee: 0
                    // qFeeToken: 30 (0.1% * 50%)
                    // qACVendorMarkup: 0
                    // qFeeTokenVendorMarkup: 30 * 10%
                    const args = [
                      tps[0].address,
                      tps[2].address,
                      charlie,
                      charlie,
                      pEth(2350),
                      pEth("9345.800000000000000019"),
                      0,
                      pEth(0.15),
                      0,
                      pEth(3),
                      vendor,
                    ];
                    await expect(executionTxs[2])
                      .to.emit(buckets[2].mocQueue, "TPSwappedForTP")
                      .withArgs(...args, anyValue); // operID is not relevant here
                  });
                  it("THEN combined coverage is 612.11", async function () {
                    assertPrec(await mocMultiCollateralGuard.getCombinedCglb(), "612.111111111111111203");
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
        describe("AND a swapTPforTP operation is done on bucket 0 for 47000 TP0 to TP1", function () {
          beforeEach(async function () {
            await mocFunctions[0].swapTPforTP({ tpFrom: tps[0], tpTo: tps[1], from: alice, qTP: 47000 });
            // verify that operation succeeds
            expect(tpBalanceBefore).to.be.gt(await tps[0].balanceOf(alice));
          });
          it("THEN combined coverage is still above combined ctargema", async function () {
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.greaterThanOrEqual(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
        });
        describe("AND a swapTPforTP operation is done on bucket 1 for 23500 TP0 to TP1", function () {
          beforeEach(async function () {
            await mocFunctions[1].swapTPforTP({ tpFrom: tps[0], tpTo: tps[1], from: alice, qTP: 23500 });
          });
          it("THEN operation fails because low coverage", async function () {
            expect(tpBalanceBefore).to.be.equal(await tps[0].balanceOf(alice));
          });
        });
        describe("AND a swapTPforTP operation is done on bucket 0 for 52.5 TP1 to TP0", function () {
          beforeEach(async function () {
            tpBalanceBefore = await tps[1].balanceOf(alice);
            await mocFunctions[0].swapTPforTP({ tpFrom: tps[1], tpTo: tps[0], from: alice, qTP: 52.5 });
          });
          it("THEN operation fails because low coverage", async function () {
            expect(tpBalanceBefore).to.be.equal(await tps[1].balanceOf(alice));
          });
        });
        describe("AND a swapTPforTP operation is done on bucket 1 for 52.5 TP1 to TP0", function () {
          beforeEach(async function () {
            tpBalanceBefore = await tps[1].balanceOf(alice);
            await mocFunctions[1].swapTPforTP({ tpFrom: tps[1], tpTo: tps[0], from: alice, qTP: 52.5 });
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
            // verify that coverage is below the target and is not operable
            expect(await mocMultiCollateralGuard.getCombinedCglb()).to.be.lessThan(
              await mocMultiCollateralGuard.getCombinedCtargemaCA(),
            );
          });
          describe("AND a swapTPforTP operation is done on bucket 0 for 47000 TP0 for TP1", function () {
            beforeEach(async function () {
              combCoverageBefore = await mocMultiCollateralGuard.getCombinedCglb();
              await mocFunctions[0].swapTPforTP({ tpFrom: tps[0], tpTo: tps[1], from: alice, qTP: 47000 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.gt(await tps[0].balanceOf(alice));
            });
            it("THEN combined coverage didn't change", async function () {
              expect(combCoverageBefore).to.be.equal(await mocMultiCollateralGuard.getCombinedCglb());
            });
          });
          describe("AND a swapTPforTP operation is done on bucket 1 for 52.5 TP1 to TP0", function () {
            beforeEach(async function () {
              tpBalanceBefore = await tps[1].balanceOf(alice);
              combCoverageBefore = await mocMultiCollateralGuard.getCombinedCglb();
              await mocFunctions[1].swapTPforTP({ tpFrom: tps[1], tpTo: tps[0], from: alice, qTP: 52.5 });
              // verify that operation succeeds
              expect(tpBalanceBefore).to.be.gt(await tps[1].balanceOf(alice));
            });
            it("THEN combined coverage didn't change", async function () {
              expect(combCoverageBefore).to.be.equal(await mocMultiCollateralGuard.getCombinedCglb());
            });
          });
        });
      });
    });
  });
});
