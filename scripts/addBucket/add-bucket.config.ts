import { BigNumber } from "ethers";
import { Address } from "hardhat-deploy/types";
import { DeployParameters } from "../types";

const ONE = BigNumber.from((1e18).toString());
const DAY_BLOCK_SPAN = 2880;
const WEEK_BLOCK_SPAN = DAY_BLOCK_SPAN * 7;
const MONTH_BLOCK_SPAN = DAY_BLOCK_SPAN * 30;

// Moc Addresses are picked up by network configuration
type AddBucketParams = Omit<DeployParameters, "mocAddresses"> & { bucketId: string; mocMultiCollateralGuard?: Address };

export const addBucketConfig: AddBucketParams = {
  bucketId: "_bucket4",
  coreParams: {
    protThrld: ONE.mul(2), // 2
    liqThrld: ONE.mul(104).div(100), // 1.04
    emaCalculationBlockSpan: DAY_BLOCK_SPAN,
    successFee: ONE.mul(10).div(100), // 10%
    appreciationFactor: ONE.mul(50).div(100), // 50%
    tcInterestRate: ONE.mul(5).div(100000), // 0.005% : weekly 0.0025 / 365 * 7
    tcInterestPaymentBlockSpan: WEEK_BLOCK_SPAN,
    decayBlockSpan: DAY_BLOCK_SPAN,
    transferMaxGas: 3000,
  },
  settlementParams: {
    bes: MONTH_BLOCK_SPAN,
  },
  feeParams: {
    feeRetainer: ONE.mul(0), // 0%
    mintFee: ONE.mul(5).div(100), // 5%
    redeemFee: ONE.mul(5).div(100), // 5%
    swapTPforTPFee: ONE.mul(1).div(100), // 1%
    swapTPforTCFee: ONE.mul(1).div(100), // 1%
    swapTCforTPFee: ONE.mul(1).div(100), // 1%
    redeemTCandTPFee: ONE.mul(8).div(100), // 8%
    mintTCandTPFee: ONE.mul(8).div(100), // 8%
    feeTokenPct: ONE.mul(5).div(10), // 50%
  },
  ctParams: {
    name: "CollateralToken",
    symbol: "CT",
  },
  tpParams: {
    tpParams: [
      {
        mintFee: ONE.mul(5).div(100), // 5%
        redeemFee: ONE.mul(5).div(100), // 5%
        ctarg: ONE.mul(5), // 5
        initialEma: ONE, // 1
        smoothingFactor: ONE.mul(5).div(100), // 0.05
      },
    ],
  },
  queueParams: {
    minOperWaitingBlk: 1,
    maxOperPerBatch: 10,
    execFeeParams: {
      tcMintExecFee: BigNumber.from("1000000"),
      tcRedeemExecFee: BigNumber.from("1000001"),
      tpMintExecFee: BigNumber.from("1000002"),
      tpRedeemExecFee: BigNumber.from("1000003"),
      mintTCandTPExecFee: BigNumber.from("2000000"),
      redeemTCandTPExecFee: BigNumber.from("2000001"),
      swapTPforTPExecFee: BigNumber.from("2000002"),
      swapTPforTCExecFee: BigNumber.from("1000003"),
      swapTCforTPExecFee: BigNumber.from("1000004"),
    },
  },
  gasLimit: 6800000,
};
