// @ts-nocheck
import { getNamedAccounts, ethers } from "hardhat";
import { Address } from "hardhat-deploy/dist/types";
import { mineNBlocks, pEth, simParams } from "../helpers/utils";
import { MocRC20 } from "../../typechain";

const gasEstimationExecBehavior = function ({
  bucketAmount = 1,
  tpAmount,
  iterations,
  avgOperPerBatch,
}: {
  bucketAmount?: number;
  tpAmount: number;
  iterations: number;
  avgOperPerBatch: number;
}) {
  let buckets: { contracts: any; functions: any }[] = [];
  let feeToken: MocRC20;
  let alice: Address;
  let bob: Address;
  let charlie: Address;
  let vendor: Address;
  let gasSummaries = {};
  const { gasPrice, btcUsdPrice } = simParams();

  const gasData = (currStats, gasUsed: number) => ({
    count: currStats.count + 1,
    min: Math.min(currStats.min, gasUsed),
    avg: currStats.avg + gasUsed,
    max: Math.max(currStats.max, gasUsed),
  });

  const setStats = async (op, operationsInBatch, tx) => {
    const txReceipt = await tx.wait();

    const topicOpError = buckets[0].contracts.mocQueue.interface.getEvent("OperationError").topicHash;
    const topicUnhandledError = buckets[0].contracts.mocQueue.interface.getEvent("UnhandledError").topicHash;
    const failed = txReceipt?.logs?.some(it => it.topics[0] === topicOpError || it.topics[0] === topicUnhandledError);
    // Failed operations shouldn't be accounted
    if (failed) {
      console.log("FAILED OPERATION !!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
      return;
    }
    const gasUsedPerOper = Number(txReceipt.gasUsed) / operationsInBatch;
    gasSummaries[op] = gasData(gasSummaries[op], gasUsedPerOper);
  };

  const describeConditional = process.env.GAS_ESTIMATION === "true" ? describe : describe.skip;
  describeConditional("Feature: queue executing gas estimation per Operation Type", function () {
    beforeEach(async function () {
      if (bucketAmount > 1) {
        buckets = this.buckets.map((it, i) => ({ contracts: it, functions: this.bucketsFncs[i] }));
      } else {
        buckets[0] = { contracts: this.mocContracts, functions: this.mocFunctions };
      }
      feeToken = buckets[0].contracts.feeToken;
      ({ alice, bob, charlie, vendor } = await getNamedAccounts());
      // initialize bucket to not skip the functions where there are comparisons with 0
      for (let j = 0; j < bucketAmount; j++) {
        await buckets[j].functions.mintTC({ from: alice, qTC: 10e9 });
      }
      await Promise.all(
        buckets[0].contracts.mocPeggedTokens.map((p, i) => buckets[0].functions.mintTP({ i, from: alice, qTP: 10e6 })),
      );

      // Guarantee Alice has fee Token Balance
      await feeToken.mint(alice, pEth(10e3));
    });

    it("RESULTS:", async function () {
      const getParams = (index: number) => {
        const i = index % tpAmount;
        const iTo = (index + 1) % tpAmount;
        const result = { i, iFrom: i, iTo, from: alice, qTC: 1, qTP: 100, execute: false };
        // Ensure at least on time we get the max and min cases
        if (index == 0) {
          result.to = undefined;
          result.vendor = undefined;
        } else if (index == 1) {
          result.to = bob;
          result.vendor = vendor;
        } else {
          // Randomly sends funds to other user or himself (undefined)
          result.to = [undefined, alice, bob, charlie][(Math.random() * 4).toFixed(0)];
          // Use Vendors 80 % of the time
          result.vendor = Math.random() > 0.2 ? vendor : undefined;
        }
        return result;
      };

      const operWrap = (j, index, f) => async args => {
        let feeTokenProbability = Math.random();
        // Ensure at least on time we get the min (index = 0) and max (index = 1) cases
        if (index == 0) {
          feeTokenProbability = 0;
        } else if (index == 1) {
          feeTokenProbability = 1;
        }
        // Use fee Token ~50% of the time
        await feeToken
          .connect(await ethers.getSigner(alice))
          .approve(buckets[j].contracts.mocImpl.target.toString(), pEth(feeTokenProbability > 0.5 ? 100 : 0));
        return f(args);
      };
      const getOps = mocFncs => {
        const operations = {
          mintTC: (j, i) => operWrap(j, i, mocFncs.mintTC)({ ...getParams(i) }),
          redeemTC: (j, i) => operWrap(j, i, mocFncs.redeemTC)(getParams(i)),
          mintTP: (j, i) => operWrap(j, i, mocFncs.mintTP)(getParams(i)),
          redeemTP: (j, i) => operWrap(j, i, mocFncs.redeemTP)(getParams(i)),
          swapTPforTC: (j, i) => operWrap(j, i, mocFncs.swapTPforTC)(getParams(i)),
          swapTCforTP: (j, i) => operWrap(j, i, mocFncs.swapTCforTP)(getParams(i)),
          redeemTCandTP: (j, i) => operWrap(j, i, mocFncs.redeemTCandTP)(getParams(i)),
          mintTCandTP: (j, i) => operWrap(j, i, mocFncs.mintTCandTP)(getParams(i)),
        };
        if (tpAmount > 1) {
          operations.swapTPforTP = (j, i) => operWrap(j, i, mocFncs.swapTPforTP)(getParams(i));
        }
        return operations;
      };
      const ops = buckets.map(it => getOps(it.functions));
      for (let i = 0; i < iterations; i++) {
        const batchSize = Math.max(1, (Math.random() * avgOperPerBatch).toFixed(0));
        let operPerBucket = Math.max(1, batchSize / bucketAmount);
        for (let op of Object.keys(ops[0])) {
          for (let j = 0; j < bucketAmount; j++) {
            operPerBucket = j == bucketAmount - 1 ? batchSize - operPerBucket : operPerBucket;
            const mocFnc = buckets[j].functions;
            if (i == 0) {
              gasSummaries[op] = { min: Number.MAX_SAFE_INTEGER, max: 0, avg: 0, count: 0 };
            }
            for (let k = 0; k < operPerBucket; k++) {
              await mineNBlocks((Math.random() * 5).toFixed(0));
              await Promise.all(
                Array.from(Array(tpAmount).keys()).map(i => {
                  return mocFnc.pokePrice(i, 0.95 + Math.random() / 10);
                }),
              );

              // queue de Operation
              await ops[j][op](j, i + k);
            }
          }
          await setStats(op, batchSize, await buckets[0].functions.executeQueue());
        }
      }
      for (let op of Object.keys(ops[0])) {
        gasSummaries[op].avg = (gasSummaries[op].avg / gasSummaries[op].count).toFixed(0);
        gasSummaries[op].min = gasSummaries[op].min.toFixed(0);
        gasSummaries[op].max = gasSummaries[op].max.toFixed(0);
        gasSummaries[op]["~fee USD"] = ((gasSummaries[op].avg * gasPrice * btcUsdPrice) / 1e18).toFixed(2);
      }
      console.table(gasSummaries);
    }).timeout(10e6);
  });
};

export { gasEstimationExecBehavior };
