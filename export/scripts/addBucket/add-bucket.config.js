"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addBucketConfig = void 0;
var ethers_1 = require("ethers");
var ONE = ethers_1.BigNumber.from((1e18).toString());
var DAY_BLOCK_SPAN = 2880;
var WEEK_BLOCK_SPAN = DAY_BLOCK_SPAN * 7;
var MONTH_BLOCK_SPAN = DAY_BLOCK_SPAN * 30;
exports.addBucketConfig = {
    bucketId: "_bucket4",
    coreParams: {
        protThrld: ONE.mul(2),
        liqThrld: ONE.mul(104).div(100),
        emaCalculationBlockSpan: DAY_BLOCK_SPAN,
        successFee: ONE.mul(10).div(100),
        appreciationFactor: ONE.mul(50).div(100),
        tcInterestRate: ONE.mul(5).div(100000),
        tcInterestPaymentBlockSpan: WEEK_BLOCK_SPAN,
        decayBlockSpan: DAY_BLOCK_SPAN,
        transferMaxGas: 3000,
    },
    settlementParams: {
        bes: MONTH_BLOCK_SPAN,
    },
    feeParams: {
        feeRetainer: ONE.mul(0),
        mintFee: ONE.mul(5).div(100),
        redeemFee: ONE.mul(5).div(100),
        swapTPforTPFee: ONE.mul(1).div(100),
        swapTPforTCFee: ONE.mul(1).div(100),
        swapTCforTPFee: ONE.mul(1).div(100),
        redeemTCandTPFee: ONE.mul(8).div(100),
        mintTCandTPFee: ONE.mul(8).div(100),
        feeTokenPct: ONE.mul(5).div(10), // 50%
    },
    ctParams: {
        name: "CollateralToken",
        symbol: "CT",
    },
    tpParams: {
        tpParams: [
            {
                mintFee: ONE.mul(5).div(100),
                redeemFee: ONE.mul(5).div(100),
                ctarg: ONE.mul(5),
                initialEma: ONE,
                smoothingFactor: ONE.mul(5).div(100), // 0.05
            },
        ],
    },
    queueParams: {
        minOperWaitingBlk: 1,
        maxOperPerBatch: 10,
        execFeeParams: {
            tcMintExecFee: ethers_1.BigNumber.from("1000000"),
            tcRedeemExecFee: ethers_1.BigNumber.from("1000001"),
            tpMintExecFee: ethers_1.BigNumber.from("1000002"),
            tpRedeemExecFee: ethers_1.BigNumber.from("1000003"),
            mintTCandTPExecFee: ethers_1.BigNumber.from("2000000"),
            redeemTCandTPExecFee: ethers_1.BigNumber.from("2000001"),
            swapTPforTPExecFee: ethers_1.BigNumber.from("2000002"),
            swapTPforTCExecFee: ethers_1.BigNumber.from("1000003"),
            swapTCforTPExecFee: ethers_1.BigNumber.from("1000004"),
        },
    },
    gasLimit: 6800000,
};
//# sourceMappingURL=add-bucket.config.js.map