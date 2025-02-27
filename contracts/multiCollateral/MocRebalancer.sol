// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.20;

import { MocMultiCollateralBase, BucketParams, MocOperations } from "./MocMultiCollateralBase.sol";
import { ISwapRouter } from "../interfaces/ISwapRouter.sol";
import { IWrapper } from "../interfaces/IWrapper.sol";
import { IPriceProvider } from "../interfaces/IPriceProvider.sol";
import { IDataProvider } from "../interfaces/IDataProvider.sol";
import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title MocRebalancer
 * @notice It provides the methods to articulate the rebalance of AC and TP between buckets
 * It is used for:
 *  - micro liquidations: when a bucket coverage goes below the micro liquidation threshold and
 *   a certain amount of TP must be rebalanced to another bucket, the one with the best score
 *  - liquidation: when a bucket coverage goes below the liquidation threshold and
 *   all its TPs must be rebalanced to another bucket
 *  Both process can be limited by a max amount of AC allowed to swap and the target bucket capacity to
 *  receive the tokens. If there is one of those limits, it should be executed continuously in successive txs until the
 *  necessary amount of TPs were rebalanced.
 *  In a liquidation case, that could mean, remove all the buckets TPs and be full liquidated. After that
 *  the bucket will be removed from the MultiCollateral system
 *
 */
abstract contract MocRebalancer is MocMultiCollateralBase {
    // ------- Custom Errors -------
    error MissingProviderPrice(address priceProviderAddress_);
    error MissingProviderData(address dataProviderAddress_);
    error MicroLiquidationNotAvailable();
    error LiquidationNotAvailable();
    error NoTargetBucketAvailableToRebalance();
    error BucketNotLiquidated();
    error CoinbaseRebalanceTransferFailed();
    error ExecutionFeePaymentFailed();

    // ------- Events -------
    event MicroLiquidationExecuted(
        address executor_,
        address indexed originBucket,
        address indexed targetBucket_,
        address indexed targetTP_,
        uint256 qACtoSwap_,
        uint256 qACOut_,
        uint256 qTPtoRebalance_,
        uint256 qACExecFee_
    );
    event PartialLiquidationExecuted(
        address executor_,
        address indexed originBucket,
        address indexed targetBucket_,
        address indexed targetTP_,
        uint256 qACtoSwap_,
        uint256 qACOut_,
        uint256 qTPtoRebalance_,
        uint256 qACExecFee_
    );
    event BucketLiquidated(address indexed originBucket);

    // ------- Storage Rebalance -------
    // exchange to swap AC from the bucket that is gonna be rebalanced to the target one with more coverage
    ISwapRouter public swapRouter;
    // coinbase RC20 wrapper. Used to swap coinbase on the exchange
    address public coinbaseRC20Wrapper;
    // bucket AC to coinbase price provider
    mapping(MocOperations bucket => IPriceProvider acCoinbasePriceProvider) public acCoinbasePriceProvider;
    // peek the max amount of AC that can be rebalanced on a single operation
    mapping(MocOperations bucket => IDataProvider maxACtoSwapProvider) public maxACtoSwapProvider;
    // swap fee for the originBucketAC / targetBucketAC pool
    mapping(MocOperations originBucket => mapping(MocOperations targetBucket => uint24 swapFee)) public swapFee;

    // ------- Storage MicroLiquidation -------
    // coinbase micro liquidation execution fee. Paid from the rebalanced bucket to the executor
    uint256 public microLiquidationExecCost;
    // target coverage to reach during a micro liquidation [PREC]
    mapping(MocOperations bucket => uint256 rtcThrld) public rtcThrld;
    // threshold to trigger the micro liquidation [PREC]
    mapping(MocOperations bucket => uint256 microLiquidationThrld) public microLiquidationThrld;
    // additional pct of AC sent to the target bucket during a micro liquidation [PREC]
    mapping(MocOperations bucket => uint256 penaltyRate) public penaltyRate;

    // ------- Storage Liquidation -------
    // coinbase liquidation execution fee. Paid from the liquidated bucket to the executor
    uint256 public liquidationExecCost;

    // ------- Initializer -------
    /**
     * @notice contract initializer
     * @param swapRouter_ exchange to swap AC from the bucket that is gonna be
     *  rebalanced to the target one with more coverage
     * @param coinbaseRC20Wrapper_ coinbase RC20 wrapper. Used to swap coinbase on the exchange
     * @param microLiquidationExecCost_ coinbase micro liquidation execution fee. Paid from the
     *  rebalanced bucket to the executor
     * @param liquidationExecCost_ coinbase liquidation execution fee. Paid from the liquidated bucket to the executor
     */
    function __MocRebalancer_init(
        address swapRouter_,
        address coinbaseRC20Wrapper_,
        uint256 microLiquidationExecCost_,
        uint256 liquidationExecCost_
    ) internal onlyInitializing {
        swapRouter = ISwapRouter(swapRouter_);
        coinbaseRC20Wrapper = coinbaseRC20Wrapper_;
        microLiquidationExecCost = microLiquidationExecCost_;
        liquidationExecCost = liquidationExecCost_;
    }

    // ------- Internal Functions -------
    /**
     * @inheritdoc MocMultiCollateralBase
     */
    function _setRebalanceParams(
        MocOperations bucket_,
        BucketParams calldata params_,
        uint256 bucketsAmount
    ) internal override {
        // bucket AC to coinbase price provider
        acCoinbasePriceProvider[bucket_] = IPriceProvider(params_.acCoinbasePriceProvider);
        // peek the max amount of AC that can be rebalanced on a single operation
        maxACtoSwapProvider[bucket_] = IDataProvider(params_.maxACtoSwapProvider);
        // target coverage to reach during a micro liquidation [PREC]
        rtcThrld[bucket_] = params_.rtcThrld;
        // threshold to trigger the micro liquidation [PREC]
        microLiquidationThrld[bucket_] = params_.microLiquidationThrld;
        // additional pct of AC sent to the target bucket during a micro liquidation [PREC]
        penaltyRate[bucket_] = params_.penaltyRate;
        // fill the map with the swap fee for each bucket
        for (uint256 j = 0; j < bucketsAmount; j = unchecked_inc(j)) {
            swapFee[buckets[j]][bucket_] = params_.swapFee[j];
        }
    }

    /**
     * @notice calculates target bucket to receive micro liquidation given a `originBucket_` and the buckets array
     * @param originBucket_ origin bucket to rebalance
     * @param buckets_ buckets array
     * @return targetBucket target bucket to receive micro liquidation
     */
    function _calcTargetBucketToRebalanceOnMicroLiquidation(
        MocOperations originBucket_,
        MocOperations[] memory buckets_
    ) internal view returns (MocOperations targetBucket) {
        uint256 maxScore;
        for (uint256 j = 0; j < buckets_.length; j = unchecked_inc(j)) {
            MocOperations currBucket = buckets_[j];
            if (currBucket != originBucket_) {
                uint256 bucketCglb = currBucket.getCglb();
                if (bucketCglb > rtcThrld[currBucket]) {
                    // [PREC] = [PREC] * [N] / [PREC]
                    uint256 bucketScore = (bucketCglb * currBucket.getTotalACavailable()) / currBucket.getCtargemaCA();
                    if (bucketScore > maxScore) {
                        maxScore = bucketScore;
                        targetBucket = currBucket;
                    }
                }
            }
        }
    }

    /**
     * @notice calculates target bucket to receive liquidation given a `originBucket_` and the buckets array
     * @param originBucket_ origin bucket to rebalance
     * @param buckets_ buckets array
     * @return targetBucket target bucket to receive liquidation
     * @return thrld threshold to limit the amount of TP available to mint on target bucket
     */
    function _calcTargetBucketToRebalanceOnLiquidation(
        MocOperations originBucket_,
        MocOperations[] memory buckets_
    ) internal view returns (MocOperations targetBucket, uint256 thrld) {
        // Temporary arrays to store by matching Cglb criteria [rtcThrld, liqThrld, 0] respectively
        uint256[] memory maxScore = new uint256[](3);
        MocOperations[] memory targets = new MocOperations[](3);
        uint256[] memory thrlds = new uint256[](3);

        for (uint256 j = 0; j < buckets_.length; j = unchecked_inc(j)) {
            MocOperations currBucket = buckets_[j];
            if (currBucket != originBucket_) {
                uint256 liqThrld = currBucket.liqThrld();
                uint256 bucketCglb = currBucket.getCglb();

                // [PREC] = [PREC] * [N] / [PREC]
                uint256 bucketScore = (bucketCglb * currBucket.getTotalACavailable()) / currBucket.getCtargemaCA();
                if (bucketScore > maxScore[2]) {
                    maxScore[2] = bucketScore;
                    targets[2] = currBucket;
                    thrlds[2] = 0;
                }
                if (bucketCglb > liqThrld) {
                    if (bucketScore > maxScore[1]) {
                        maxScore[1] = bucketScore;
                        targets[1] = currBucket;
                        thrlds[1] = liqThrld;
                    }
                    uint256 bucketRTCThrld = rtcThrld[currBucket];
                    if (bucketCglb > bucketRTCThrld && bucketScore > maxScore[0]) {
                        maxScore[0] = bucketScore;
                        targets[0] = currBucket;
                        thrlds[0] = bucketRTCThrld;
                    }
                }
            }
        }
        // If there is any over the rtcThrld, we return that one
        if (address(targets[0]) != address(0)) return (targets[0], thrlds[0]);
        // Else, if there is any over the liqThrld
        if (address(targets[1]) != address(0)) return (targets[1], thrlds[1]);
        // Else, we return the best ranked
        return (targets[2], thrlds[2]);
    }

    /**
     * @notice calculates target bucket to receive micro liquidation given a `originBucket_` and the buckets array
     * @param originBucket_ origin bucket to rebalance
     * @return targetBucket target bucket to receive micro liquidation
     */
    function _getTargetBucketToRebalanceOnMicroLiquidation(
        MocOperations originBucket_
    ) internal returns (MocOperations targetBucket) {
        MocOperations[] memory bucketsArray = buckets;
        _updatesCtargemaCA(bucketsArray);
        return _calcTargetBucketToRebalanceOnMicroLiquidation(originBucket_, bucketsArray);
    }

    /**
     * @notice calculates target bucket to receive liquidation given a `originBucket_` and the buckets array
     * @param originBucket_ origin bucket to rebalance
     * @return targetBucket target bucket to receive liquidation
     * @return thrld threshold to limit the amount of TP available to mint on target bucket
     */
    function _getTargetBucketToRebalanceOnLiquidation(
        MocOperations originBucket_
    ) internal returns (MocOperations targetBucket, uint256 thrld) {
        MocOperations[] memory bucketsArray = buckets;
        _updatesCtargemaCA(bucketsArray);
        return _calcTargetBucketToRebalanceOnLiquidation(originBucket_, bucketsArray);
    }

    /**
     * @notice gets target TP to rebalance given a `originBucket_`
     * @param originBucket_ origin bucket to rebalance
     * @return targetTP target TP to rebalance
     */
    function _getTPMostLockedAC(MocOperations originBucket_) internal view returns (address) {
        uint256 tpAmount = originBucket_.getTpAmount();
        if (tpAmount == 1) return address(originBucket_.tpTokens(0));

        uint256 maxLckAC;
        uint256 iTPMaxLckAC;
        for (uint256 i = 0; i < tpAmount; i = unchecked_inc(i)) {
            uint256 lckAC = originBucket_.getLckACByTP(i);
            if (lckAC > maxLckAC) {
                maxLckAC = lckAC;
                iTPMaxLckAC = i;
            }
        }
        return address(originBucket_.tpTokens(iTPMaxLckAC));
    }

    /**
     * @notice calculates TP available to mint for a `targetBucket_` and a `targetTP_`
     * @param targetBucket_ target bucket to rebalance
     * @param targetTP_ target TP to rebalance
     * @param thrld_ threshold to limit the amount of TP available to mint on target bucket
     * @return tpAvailable amount of TP available on target bucket
     */
    function _calcTPAvailableTargetBucket(
        MocOperations targetBucket_,
        address targetTP_,
        uint256 thrld_
    ) internal view returns (uint256) {
        if (thrld_ <= ONE) return UINT256_MAX;
        uint256 bucketCglb = targetBucket_.getCglb();
        // [PREC²] = ([PREC] - [PREC]) * [N]) * [PREC]
        uint256 num = (bucketCglb - thrld_) * targetBucket_.getTotalACavailable() * targetBucket_.getPACtp(targetTP_);
        // [PREC²] = [PREC] * ([PREC] - [PREC])
        uint256 den = bucketCglb * (thrld_ - ONE);
        // [N] = [PREC²] / [PREC²]
        return num / den;
    }

    /**
     * @notice fetch data from providers used on rebalance operations
     * @param originBucket_ origen bucket to rebalance
     * @return AC coinbase price
     * @return max AC to rebalance
     */
    function _peekRebalanceProviders(MocOperations originBucket_) internal view returns (uint256, uint256) {
        bytes32 acCoinbasePrice;
        bytes32 maxACtoSwap;
        bool has;
        (acCoinbasePrice, has) = acCoinbasePriceProvider[originBucket_].peek();
        if (!has) revert MissingProviderPrice(address(acCoinbasePriceProvider[originBucket_]));
        (maxACtoSwap, has) = maxACtoSwapProvider[originBucket_].peek();
        if (!has) revert MissingProviderData(address(maxACtoSwapProvider[originBucket_]));
        return (uint256(acCoinbasePrice), uint256(maxACtoSwap));
    }

    /**
     * @notice calculates qAC and qTP to rebalance
     * @param originBucket_ origen bucket to rebalance
     * @param targetBucket_ target bucket to rebalance
     * @param targetTP_ target TP to rebalance
     * @param thrld_ threshold to limit the amount of TP available to mint on target bucket
     * @param isMicroLiquidation_ true if it is a micro liquidation
     * @param baseGasPrice_ base gas price you want the execFee calculation to use
     * @return qACToSwap amount of AC from origin bucket to swap
     * @return qTPToRebalance amount of TP to rebalance
     * @return qACExecFee amount of AC for execution fee
     */
    function _calcACAndTPtoRebalance(
        MocOperations originBucket_,
        MocOperations targetBucket_,
        address targetTP_,
        uint256 thrld_,
        bool isMicroLiquidation_,
        uint256 baseGasPrice_
    ) internal view returns (uint256 qACToSwap, uint256 qTPToRebalance, uint256 qACExecFee) {
        (uint256 acCoinbasePrice, uint256 maxACtoSwap) = _peekRebalanceProviders(originBucket_);
        uint256 pACtp = originBucket_.getPACtp(targetTP_);
        uint256 totalACavailable = originBucket_.getTotalACavailable();
        uint256 lckAC = originBucket_.getLckAC();

        // Calculate the max amount of TP to rebalance
        qTPToRebalance = Math.min(
            originBucket_.getNTP(targetTP_),
            _calcTPAvailableTargetBucket(targetBucket_, targetTP_, thrld_)
        );

        if (isMicroLiquidation_) {
            // [N] = [N] * [PREC] / [PREC]
            qACExecFee = _divPrec(microLiquidationExecCost * baseGasPrice_, acCoinbasePrice);
            // [PREC] = [PREC] + [PREC]
            uint256 onePlusPR = ONE + penaltyRate[originBucket_];
            // calculates the amount of AC to reach the target RTC coverage
            // [N] = [PREC] * [N] + [N] * [PREC] - [N] * [PREC] / [PREC] - [PREC]
            uint256 qACOnTP = (thrld_ * lckAC + qACExecFee * PRECISION - totalACavailable * PRECISION) /
                (thrld_ - onePlusPR);

            // [N] = [N] * [PREC] / [PREC]
            uint256 maxACAvailableOnTP = _divPrec(qTPToRebalance, pACtp);
            // if there is a TP limit on the origin or target bucket we use that amount of AC instead
            if (qACOnTP > maxACAvailableOnTP) {
                qACOnTP = maxACAvailableOnTP;
            } else {
                // [N] = [N] * [PREC] / [PREC]
                qTPToRebalance = _mulPrec(qACOnTP, pACtp);
            }

            // [N] = [N] * [PREC] / [PREC]
            qACToSwap = _mulPrec(qACOnTP, onePlusPR);
            if (qACToSwap > maxACtoSwap) {
                qACToSwap = maxACtoSwap;
                // [N] = [N] * [PREC] / [PREC]
                qTPToRebalance = (qACToSwap * pACtp) / onePlusPR;
            }
        } else {
            // [N] = [N] * [PREC] / [PREC]
            qACExecFee = _divPrec(liquidationExecCost * baseGasPrice_, acCoinbasePrice);
            // calculates TP liquidation price
            // [PREC] = [PREC] * [N] / ([N] - [N])
            uint256 tpLiqPrice = (pACtp * lckAC) / (totalACavailable - qACExecFee);
            // [N] = [N] * [PREC] / [PREC]
            qACToSwap = _divPrec(qTPToRebalance, tpLiqPrice);

            // if there is a AC limit on the max amount allowed to swap parameter we use it instead
            if (qACToSwap > maxACtoSwap) {
                qACToSwap = maxACtoSwap;
                // [N] = [N] * [PREC] / [PREC]
                qTPToRebalance = _mulPrec(qACToSwap, tpLiqPrice);
            }
            // if we are removing all the AC from the bucket, ensure do not revert by underflow due rounding errors
            if (qACToSwap + qACExecFee > totalACavailable) {
                // the difference is absorbed on the qACExecFee
                qACExecFee = totalACavailable - qACToSwap;
            }
        }
        return (qACToSwap, qTPToRebalance, qACExecFee);
    }

    /**
     * @notice moves AC and TP from `originBucket_` to `targetBucket_'
     * @param originBucket_ origen bucket to rebalance
     * @param targetBucket_ target bucket to rebalance
     * @param targetTP_ target TP to rebalance
     * @param qACtoSwap_ amount of AC from origin bucket to swap
     * @param qTPtoRebalance_ amount of TP to rebalance
     * @param qACExecFee_ amount of AC for execution fee
     * @param executionFeeRecipient_ address who receives all the execution fee
     * @return qACOut amount of AC sent to target bucket
     */
    function _rebalanceBuckets(
        MocOperations originBucket_,
        MocOperations targetBucket_,
        address targetTP_,
        uint256 qACtoSwap_,
        uint256 qTPtoRebalance_,
        uint256 qACExecFee_,
        address executionFeeRecipient_
    ) internal returns (uint256 qACOut) {
        address tokenIn = originBucket_.acToken();
        address tokenOut = targetBucket_.acToken();
        bool tokenInIsCoinbase;
        bool tokenOutIsCoinbase;

        // subtract TP and AC from the origin bucket. AC is sent to this address
        originBucket_.rebalance(targetTP_, qTPtoRebalance_, qACtoSwap_ + qACExecFee_);

        if (tokenOut == address(0)) {
            tokenOut = coinbaseRC20Wrapper;
            tokenOutIsCoinbase = true;
        } else if (tokenIn == address(0)) {
            tokenIn = coinbaseRC20Wrapper;
            IWrapper(tokenIn).deposit{ value: qACtoSwap_ }();
            tokenInIsCoinbase = true;
        }

        IERC20(tokenIn).approve(address(swapRouter), qACtoSwap_);
        // swapRouter ref. https://docs.uniswap.org/contracts/v3/reference/periphery/interfaces/ISwapRouter
        ISwapRouter.ExactInputSingleParams memory params = ISwapRouter.ExactInputSingleParams({
            tokenIn: tokenIn,
            tokenOut: tokenOut,
            fee: swapFee[originBucket_][targetBucket_],
            recipient: tokenOutIsCoinbase ? address(this) : address(targetBucket_),
            amountIn: qACtoSwap_,
            amountOutMinimum: 0,
            sqrtPriceLimitX96: 0
        });

        // Execute the swap
        qACOut = swapRouter.exactInputSingle(params);

        // add TP to the target bucket
        targetBucket_.acceptRebalance(targetTP_, qTPtoRebalance_);

        bool success;
        if (tokenOutIsCoinbase) {
            IWrapper(tokenOut).withdraw(qACOut);
            // solhint-disable-next-line avoid-low-level-calls
            (success, ) = address(targetBucket_).call{ value: qACOut }("");
            if (!success) revert CoinbaseRebalanceTransferFailed();
        }
        // take account the injected collateral
        targetBucket_.refreshACBalance();

        if (tokenInIsCoinbase) {
            // solhint-disable-next-line avoid-low-level-calls
            (success, ) = executionFeeRecipient_.call{ value: qACExecFee_ }("");
            if (!success) revert ExecutionFeePaymentFailed();
        } else {
            SafeERC20.safeTransfer(IERC20(tokenIn), executionFeeRecipient_, qACExecFee_);
        }
    }

    /**
     * @notice set liquidated and remove bucket form the multi collateral protocol
     * @param bucket_ bucket to remove and liquidate
     */
    function _liquidateAndRemoveBucket(MocOperations bucket_) internal {
        bucket_.setLiquidated();
        BucketIndex storage iBucketLiquidated = bucketIndex[bucket_];
        emit BucketLiquidated(address(bucket_));

        // the last bucket cannot be removed from the buckets array because view function will fail
        // and executeLiquidatedBucket will be useless. If this situation arises, it is recommended to deploy
        // an entirely new protocol to get back in the game.
        if (buckets.length == 1) {
            iBucketLiquidated.exists = false;
            iBucketLiquidated.liquidated = true;
            return;
        }

        MocOperations bucketToMove = buckets[buckets.length - 1];

        // move last bucket to the new index on the array
        buckets[iBucketLiquidated.index] = bucketToMove;
        // set new array index
        bucketIndex[bucketToMove].index = iBucketLiquidated.index;
        // reset bucket removed index
        iBucketLiquidated.index = 0;
        iBucketLiquidated.exists = false;
        iBucketLiquidated.liquidated = true;

        // remove last item from the array
        buckets.pop();
    }

    // ------- External Functions -------

    /**
     * @notice verifies if bucket micro liquidation is available,
     *  checking if bucket coverage > liquidation && bucket coverage <= micro liquidation
     * @return true if micro liquidation threshold is reached, false otherwise
     */
    function isMicroLiquidationAvailable(MocOperations originBucket_) public view returns (bool) {
        uint256 cglb = originBucket_.getCglb();
        return (cglb > originBucket_.liqThrld() && cglb <= microLiquidationThrld[originBucket_]);
    }

    /**
     * @notice verifies if liquidation threshold has been reached and liq is enabled on `originBucket_`
     * @return true if liquidation threshold is reached, false otherwise
     */
    function isLiquidationAvailable(MocOperations originBucket_) public view returns (bool) {
        return originBucket_.isLiquidationAvailable();
    }

    /**
     * @notice gets qAC and qTP to rebalance on a micro liquidation
     * @param originBucket_ origen bucket to rebalance
     * @param baseGasPrice_ base gas price you want the execFee calculation to use, zero for network basefee
     * @return targetBucket target bucket to rebalance
     * @return targetTP target TP to rebalance
     * @return qACToSwap amount of AC from origin bucket to swap
     * @return qTPToRebalance amount of TP to rebalance
     * @return qACExecFee amount of AC for execution fee
     */
    function getACAndTPtoRebalanceOnMicroLiquidation(
        MocOperations originBucket_,
        uint256 baseGasPrice_
    )
        external
        view
        returns (
            MocOperations targetBucket,
            address targetTP,
            uint256 qACToSwap,
            uint256 qTPToRebalance,
            uint256 qACExecFee
        )
    {
        if (!isMicroLiquidationAvailable(originBucket_)) return (MocOperations(address(0)), address(0), 0, 0, 0);
        targetBucket = _calcTargetBucketToRebalanceOnMicroLiquidation(originBucket_, buckets);
        if (address(targetBucket) == address(0)) return (MocOperations(address(0)), address(0), 0, 0, 0);
        targetTP = _getTPMostLockedAC(originBucket_);

        (qACToSwap, qTPToRebalance, qACExecFee) = _calcACAndTPtoRebalance(
            originBucket_,
            targetBucket,
            targetTP,
            rtcThrld[targetBucket],
            true /*isMicroLiquidation == true*/,
            baseGasPrice_ == 0 ? block.basefee : baseGasPrice_
        );
        return (targetBucket, targetTP, qACToSwap, qTPToRebalance, qACExecFee);
    }

    /**
     * @notice gets qAC and qTP to rebalance on a liquidation
     * @param originBucket_ origen bucket to liquidate
     * @param baseGasPrice_ base gas price you want the execFee calculation to use, zero for network basefee
     * @return targetBucket target bucket to receive liquidation
     * @return targetTP target TP to rebalance
     * @return qACToSwap amount of AC from origin bucket to swap
     * @return qTPToRebalance amount of TP to rebalance
     * @return qACExecFee amount of AC for execution fee
     */
    function getACAndTPtoRebalanceOnLiquidation(
        MocOperations originBucket_,
        uint256 baseGasPrice_
    )
        external
        view
        returns (
            MocOperations targetBucket,
            address targetTP,
            uint256 qACToSwap,
            uint256 qTPToRebalance,
            uint256 qACExecFee
        )
    {
        if (!isLiquidationAvailable(originBucket_)) return (MocOperations(address(0)), address(0), 0, 0, 0);
        uint256 thrld;
        (targetBucket, thrld) = _calcTargetBucketToRebalanceOnLiquidation(originBucket_, buckets);
        if (address(targetBucket) == address(0)) return (MocOperations(address(0)), address(0), 0, 0, 0);
        targetTP = _getTPMostLockedAC(originBucket_);

        (qACToSwap, qTPToRebalance, qACExecFee) = _calcACAndTPtoRebalance(
            originBucket_,
            targetBucket,
            targetTP,
            thrld,
            false /*isMicroLiquidation == false*/,
            baseGasPrice_ == 0 ? block.basefee : baseGasPrice_
        );
        return (targetBucket, targetTP, qACToSwap, qTPToRebalance, qACExecFee);
    }

    /**
     * @notice execute micro liquidation on `originBucket_`
     * @param originBucket_ origin bucket to rebalance
     * @param executionFeeRecipient_ address who receives all the execution fee
     */
    // slither-disable-next-line reentrancy-no-eth
    function execMicroLiquidation(
        MocOperations originBucket_,
        address executionFeeRecipient_
    ) external notPaused nonReentrant {
        BucketIndex storage iBucket = bucketIndex[originBucket_];
        if (!iBucket.exists) revert BucketDoesNotExist();
        // Before evaluating micro liquidation, we need to make sure injected collateral is accounted
        originBucket_.refreshACBalance();
        if (!isMicroLiquidationAvailable(originBucket_)) revert MicroLiquidationNotAvailable();

        MocOperations targetBucket = _getTargetBucketToRebalanceOnMicroLiquidation(originBucket_);
        if (address(targetBucket) == address(0)) revert NoTargetBucketAvailableToRebalance();

        address targetTP = _getTPMostLockedAC(originBucket_);
        (uint256 qACToSwap, uint256 qTPToRebalance, uint256 qACExecFee) = _calcACAndTPtoRebalance(
            originBucket_,
            targetBucket,
            targetTP,
            rtcThrld[targetBucket],
            true /*isMicroLiquidation == true*/,
            block.basefee
        );

        uint256 qACOut = _rebalanceBuckets(
            originBucket_,
            targetBucket,
            targetTP,
            qACToSwap,
            qTPToRebalance,
            qACExecFee,
            executionFeeRecipient_
        );

        emit MicroLiquidationExecuted(
            msg.sender,
            address(originBucket_),
            address(targetBucket),
            address(targetTP),
            qACToSwap,
            qACOut,
            qTPToRebalance,
            qACExecFee
        );
    }

    /**
     * @notice execute liquidation if threshold has been reached and liq is enabled on `originBucket_`
     * @param originBucket_ origin bucket to evaluate liquidation
     * @param executionFeeRecipient_ address who receives all the execution fee
     */
    // slither-disable-next-line reentrancy-no-eth
    function execLiquidation(
        MocOperations originBucket_,
        address executionFeeRecipient_
    ) external notPaused nonReentrant {
        BucketIndex storage iBucket = bucketIndex[originBucket_];
        if (!iBucket.exists) revert BucketDoesNotExist();
        // Before evaluating liquidation, we need to make sure injected collateral is accounted
        originBucket_.refreshACBalance();
        if (!isLiquidationAvailable(originBucket_)) revert LiquidationNotAvailable();

        // if it is the only bucket available execute the single liquidation
        if (buckets.length == 1) {
            originBucket_.liquidate();
            _liquidateAndRemoveBucket(originBucket_);
        } else {
            (MocOperations targetBucket, uint256 thrld) = _getTargetBucketToRebalanceOnLiquidation(originBucket_);
            address targetTP = _getTPMostLockedAC(originBucket_);
            (uint256 qACToSwap, uint256 qTPToRebalance, uint256 qACExecFee) = _calcACAndTPtoRebalance(
                originBucket_,
                targetBucket,
                targetTP,
                thrld,
                false /*isMicroLiquidation == false*/,
                block.basefee
            );
            uint256 qACOut = _rebalanceBuckets(
                originBucket_,
                targetBucket,
                targetTP,
                qACToSwap,
                qTPToRebalance,
                qACExecFee,
                executionFeeRecipient_
            );
            emit PartialLiquidationExecuted(
                msg.sender,
                address(originBucket_),
                address(targetBucket),
                address(targetTP),
                qACToSwap,
                qACOut,
                qTPToRebalance,
                qACExecFee
            );

            // if bucket is empty set liquidated and remove it from the protocol
            if (originBucket_.getLckAC() == 0) {
                _liquidateAndRemoveBucket(originBucket_);
            }
        }
    }

    // ------- Only Authorized Functions -------

    /**
     * @notice sets new swap router contract address
     * @param swapRouter_ exchange to swap AC from the bucket that is gonna be
     *  rebalanced to the target one with more coverage
     */
    function setSwapRouter(address swapRouter_) external onlyAuthorizedChanger {
        swapRouter = ISwapRouter(swapRouter_);
    }

    /**
     * @notice sets new coinbase RC20 wrapper contract address
     * @param coinbaseRC20Wrapper_ coinbase RC20 wrapper. Used to swap coinbase on the exchange
     */
    function setCoinbaseRC20Wrapper(address coinbaseRC20Wrapper_) external onlyAuthorizedChanger {
        coinbaseRC20Wrapper = coinbaseRC20Wrapper_;
    }

    /**
     * @notice sets micro liquidation execution cost
     * @param microLiquidationExecCost_ coinbase micro liquidation execution fee. Paid from the
     *  rebalanced bucket to the executor
     */
    function setMicroLiquidationExecCost(uint256 microLiquidationExecCost_) external onlyAuthorizedChanger {
        microLiquidationExecCost = microLiquidationExecCost_;
    }

    /**
     * @notice sets liquidation execution cost
     * @param liquidationExecCost_ coinbase liquidation execution fee. Paid from the liquidated bucket to the executor
     */
    function setLiquidationExecCost(uint256 liquidationExecCost_) external onlyAuthorizedChanger {
        liquidationExecCost = liquidationExecCost_;
    }

    /**
     * @dev This empty reserved space is put in place to allow future versions to add new
     * variables without shifting down storage in the inheritance chain.
     * See https://docs.openzeppelin.com/contracts/4.x/upgradeable#storage_gaps
     */

    // Purposely left unused to save some state space to allow for future upgrades
    // slither-disable-next-line unused-state
    uint256[50] private __gap;
}
