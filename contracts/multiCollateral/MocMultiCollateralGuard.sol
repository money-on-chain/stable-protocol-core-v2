// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.20;

import { MocUpgradable } from "../governance/MocUpgradable.sol";
import { MocOperations } from "../core/MocOperations.sol";
import { MocQueue } from "../queue/MocQueue.sol";

/* solhint-disable-next-line max-line-length */
import { ReentrancyGuardUpgradeable } from "@openzeppelin/contracts-upgradeable/security/ReentrancyGuardUpgradeable.sol";
import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";

/**
 * @title MocMultiCollateralGuard
 * @notice this contract serves as a reference source for all buckets to determine the overall state
 * of the multi-collateral system, allowing only operations that maintain it in a healthy state
 */
contract MocMultiCollateralGuard is MocUpgradable, ReentrancyGuardUpgradeable {
    // ------- Custom Errors -------
    error BucketAlreadyExists();
    // Failure on Executor payment address coinbase transfer
    error ExecutionFeePaymentFailed();

    // ------- Events -------
    event BucketAdded(uint256 newBucketIndex_, address indexed newBucket_);

    // ------- Structs -------
    struct BucketIndex {
        // bucket index
        uint256 index;
        // true if bucket exists
        bool exists;
    }

    // ------- Storage -------

    // bucket index 0 is considered the base bucket and used to calculate the normalization factor
    MocOperations[] public buckets;
    // bucket indexes
    mapping(address => BucketIndex) public bucketIndex;

    // max amount of Operations that can be executed on a single batch,
    // gas restricted batch size to guarantee no gas limit failure
    uint256 public maxOperPerBatch;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    // ------- Initializer -------

    function initialize(address governor_, address pauser_, uint256 maxOperPerBatch_) external initializer {
        __MocUpgradable_init(governor_, pauser_);
        __ReentrancyGuard_init();
        maxOperPerBatch = maxOperPerBatch_;
    }

    // ------- Internal Functions -------

    /**
     * @notice calculates the AC price ratio between `baseBucket_ and `bucketTo_`
     * @dev nf = pACtpBase / pACtpTo
     *  we use the median of all the TP prices in order to discard outliers
     * @param pACtpsTo_ array of all AC prices for each TP for target bucket [PREC]
     * @param baseBucket_ base bucket
     * @param bucketTo_ target bucket to calculate the price ratio of, in relation to the base bucket
     * @return nf normalization factor [PREC]
     */
    function _calcNormalizationFactor(
        uint256[] memory pACtpsBaseBucket_,
        uint256[] memory pACtpsTo_,
        MocOperations baseBucket_,
        MocOperations bucketTo_
    ) internal view returns (uint256 nf) {
        for (uint256 i = 0; i < pACtpsTo_.length; i = unchecked_inc(i)) {
            address tpAddress = address(bucketTo_.tpTokens(i));
            (uint256 index, ) = baseBucket_.peggedTokenIndex(tpAddress);
            // TODO: review if it is enough with AVG or we need the median
            // [PREC] = [PREC] * [PREC] / [PREC]
            nf += _divPrec(pACtpsTo_[i], pACtpsBaseBucket_[index]);
        }
        // TODO: review, if bucket doesn't have any TP this will revert because division by zero
        // [PREC] = [PREC] / [N]
        nf /= pACtpsTo_.length;
        return nf;
    }

    // ------- External Functions -------

    /**
     * @notice evaluates whether or not the combined coverage is over the combined ctargemaCA
     * @return coverageOk true if combined coverage is above combined ctargemaCA
     */
    function evalCoverage(uint256[] memory normalizationFactors_) external returns (bool coverageOk) {
        return (calcCombinedCglb(normalizationFactors_) >= calcCombinedCtargemaCA(normalizationFactors_));
    }

    /**
     * @notice return current amount of buckets
     */
    function getBucketAmount() external view returns (uint256) {
        return buckets.length;
    }

    /**
     * @notice gets all bucket normalization factors
     * @return normalizationFactors array of normalization factors [PREC]
     */
    function getNormalizationFactors() public view returns (uint256[] memory normalizationFactors) {
        MocOperations[] memory bucketsArray = buckets;
        normalizationFactors = new uint256[](bucketsArray.length);
        normalizationFactors[0] = PRECISION;
        uint256[] memory pACtpsBaseBucket = bucketsArray[0].getPACtps();
        for (uint256 j = 1; j < bucketsArray.length; j = unchecked_inc(j)) {
            MocOperations bucket = bucketsArray[j];
            uint256[] memory pACtps = bucket.getPACtps();
            normalizationFactors[j] = _calcNormalizationFactor(pACtpsBaseBucket, pACtps, bucketsArray[0], bucket);
        }
    }

    /**
     * @notice gets all buckets combined coverage
     *  combinedCglb = (Σ cglb(i) * lckACNormalized(i)) / Σ lckACNormalized(i)
     * @param normalizationFactors_ array of normalization factors [PREC]
     * @return combinedCglb combined coverage [PREC]
     */
    function calcCombinedCglb(uint256[] memory normalizationFactors_) public view returns (uint256 combinedCglb) {
        MocOperations[] memory bucketsArray = buckets;
        uint256 num;
        uint256 den;
        // TODO: in an bulk execution scenario, only one bucket at a time would change. Optimize caching values
        for (uint256 j = 0; j < bucketsArray.length; j = unchecked_inc(j)) {
            MocOperations bucket = bucketsArray[j];
            (uint256 bucketCglb, uint256 bucketLckAC) = bucket.getCglbAndLckAC();
            // empty buckets are not considered to calculate combined coverage
            if (bucketCglb != UINT256_MAX) {
                // [PREC] = [N] * [PREC]
                uint256 lckACNormalized = bucketLckAC * normalizationFactors_[j];
                // [PREC]² = [PREC] + [PREC] * [PREC]
                num += bucketCglb * lckACNormalized;
                // [PREC] = [PREC] + [PREC]
                den += lckACNormalized;
            }
        }
        // if all the buckets are empty
        if (den == 0) return UINT256_MAX;
        // [PREC] = [PREC]² / [PREC]
        combinedCglb = num / den;
        return combinedCglb;
    }

    /**
     * @notice gets all buckets combined coverage
     *  combinedCglb = (Σ cglb(i) * lckACNormalized(i)) / Σ lckACNormalized(i)
     * @return combinedCglb combined coverage [PREC]
     */
    function getCombinedCglb() external view returns (uint256 combinedCglb) {
        return calcCombinedCglb(getNormalizationFactors());
    }

    /**
     * @notice If time, updates the EMA for all the Pegged Token prices for all the buckets.
     * @param buckets_ buckets array
     */
    function _updatesCtargemaCA(MocOperations[] memory buckets_) internal {
        for (uint256 j = 0; j < buckets_.length; j = unchecked_inc(j)) {
            buckets_[j].updateEmas();
        }
    }

    /**
     * @notice gets all buckets target coverage adjusted by Ema
     *  combinedCtargemaCA = (Σ ctargemaCA(i) * lckACNormalized(i)) / Σ lckACNormalized(i)
     * @param buckets_ buckets array
     * @param normalizationFactors_ normalization factors array
     * @return combinedCtargemaCA combined ctargemaCA [PREC]
     */
    function _calcCombinedCtargemaCA(
        MocOperations[] memory buckets_,
        uint256[] memory normalizationFactors_
    ) internal view returns (uint256 combinedCtargemaCA) {
        uint256 num;
        uint256 den;
        for (uint256 j = 0; j < buckets_.length; j = unchecked_inc(j)) {
            MocOperations bucket = buckets_[j];
            uint256 bucketLckAC = bucket.getLckAC();
            uint256 ctargemaCA = bucket.calcCtargemaCA();
            // [PREC] = [N] * [PREC]
            uint256 lckACNormalized = bucketLckAC * normalizationFactors_[j];
            // [PREC]² = [PREC] + [PREC] * [PREC]
            num += ctargemaCA * lckACNormalized;
            // [PREC] = [PREC] + [PREC]
            den += lckACNormalized;
        }
        // we must return a default value when all nTP are 0
        // slither-disable-next-line incorrect-equality
        if (den == 0) {
            return buckets[0].protThrld() * 2;
        }
        // [PREC] = [PREC]² / [PREC]
        combinedCtargemaCA = num / den;
        return combinedCtargemaCA;
    }

    /**
     * @notice If time, updates the EMAs and calcs all buckets target coverage adjusted by Ema
     *  combinedCtargemaCA = (Σ ctargemaCA(i) * lckACNormalized(i)) / Σ lckACNormalized(i)
     * @param normalizationFactors_ normalization factors array
     * @return combinedCtargemaCA combined ctargemaCA [PREC]
     */
    function calcCombinedCtargemaCA(
        uint256[] memory normalizationFactors_
    ) public returns (uint256 combinedCtargemaCA) {
        MocOperations[] memory bucketsArray = buckets;
        _updatesCtargemaCA(bucketsArray);
        return _calcCombinedCtargemaCA(bucketsArray, normalizationFactors_);
    }

    /**
     * @notice gets all buckets target coverage adjusted by Ema
     *  combinedCtargemaCA = (Σ ctargemaCA(i) * lckACNormalized(i)) / Σ lckACNormalized(i)
     * @return combinedCtargemaCA combined ctargemaCA [PREC]
     */

    function getCombinedCtargemaCA() public view returns (uint256 combinedCtargemaCA) {
        return _calcCombinedCtargemaCA(buckets, getNormalizationFactors());
    }

    /**
     * @notice gets the real TC available to redeem considering all buckets status
     * @dev this function only is valid when it is called by a bucket
     * @param bucket_ bucket that is intended to operate
     * @param normalizationFactors_ array of normalization factors [PREC]
     * @return realTCAvailableToRedeem real TC available to redeem [N]
     */
    function calcRealTCAvailableToRedeem(
        MocOperations bucket_,
        uint256[] memory normalizationFactors_
    ) public view returns (uint256 realTCAvailableToRedeem) {
        MocOperations[] memory bucketsArray = buckets;
        uint256 localTCAvailableToRedeem;
        int256 lckACemaAdjustedSigned;
        uint256 pTCacNormalized;
        // TODO: in an bulk execution scenario, only one bucket at a time would change. Optimize caching values
        for (uint256 j = 0; j < bucketsArray.length; j = unchecked_inc(j)) {
            MocOperations bucket = bucketsArray[j];
            // [PREC]² = [PREC] * [PREC]
            lckACemaAdjustedSigned += bucket.getLckACemaAdjusted() * int256(normalizationFactors_[j]);
            if (bucket == bucket_) {
                localTCAvailableToRedeem = bucket.getTCAvailableToRedeem();
                if (localTCAvailableToRedeem == 0) return 0;
                // [PREC]² = [PREC] * [PREC]
                pTCacNormalized = bucket.getPTCac() * normalizationFactors_[j];
            }
        }
        if (lckACemaAdjustedSigned <= 0) return 0;
        // [N] = [PREC]² / [PREC]²
        realTCAvailableToRedeem = uint256(lckACemaAdjustedSigned) / pTCacNormalized;
        // [N]
        return Math.min(realTCAvailableToRedeem, localTCAvailableToRedeem);
    }

    /**
     * @notice gets the real TC available to redeem considering all buckets status
     * @dev this function only is valid when it is called by a bucket
     * @param bucket_ bucket that is intended to operate
     * @return realTCAvailableToRedeem real TC available to redeem [N]
     */
    function getRealTCAvailableToRedeem(MocOperations bucket_) public view returns (uint256 realTCAvailableToRedeem) {
        return calcRealTCAvailableToRedeem(bucket_, getNormalizationFactors());
    }

    /**
     * @notice gets the real TP available to mint considering all buckets status
     * @dev this function only is valid when it is called by a bucket
     * @param bucket_ bucket that is intended to operate
     * @param tp_ Pegged Token address
     * @return realTPAvailableToMint real TP available to mint [N]
     */
    function getRealTPAvailableToMint(
        MocOperations bucket_,
        address tp_
    ) external view returns (uint256 realTPAvailableToMint) {
        int256 localTPAvailableToMintSigned;
        int256 realTPAvailableToMintSigned;
        MocOperations[] memory bucketsArray = buckets;
        // TODO: in an bulk execution scenario, only one bucket at a time would change. Optimize caching values
        for (uint256 j = 0; j < bucketsArray.length; j = unchecked_inc(j)) {
            if (bucketsArray[j] != bucket_) {
                // if TP doesn't exist in the others bucket is not taking on account
                (, bool exists) = bucketsArray[j].peggedTokenIndex(tp_);
                // [N] = [N] + [N]
                if (exists) realTPAvailableToMintSigned += bucketsArray[j].getTPAvailableToMint(tp_);
            } else {
                localTPAvailableToMintSigned = bucketsArray[j].getTPAvailableToMint(tp_);
                // [N] = [N] + [N]
                realTPAvailableToMintSigned += localTPAvailableToMintSigned;
            }
        }
        if (realTPAvailableToMintSigned <= 0 || localTPAvailableToMintSigned <= 0) return 0;
        // [N]
        return Math.min(uint256(realTPAvailableToMintSigned), uint256(localTPAvailableToMintSigned));
    }

    /**
     * @notice Processes Operations on every bucket's queue
     * @dev does not revert on Operation failure, throws events according to
     * the Oper type and result
     * @param executionFeeRecipient_ address who receives all the execution fee
     */
    function execute(address payable executionFeeRecipient_) external notPaused nonReentrant {
        uint256[] memory normalizationFactors = getNormalizationFactors();
        uint256 bucketsCounter;
        uint256 totalExecutionFee;
        uint256 remainingOperToExecute = maxOperPerBatch;
        uint256 bucketsLength = buckets.length;
        while (bucketsCounter < bucketsLength && remainingOperToExecute > 0) {
            // use block.number as bucket index seed not to start always with the same bucket
            uint256 iBucket = (block.number + bucketsCounter) % bucketsLength;
            (uint256 executionFee, uint256 operExecuted) = MocQueue(buckets[iBucket].mocQueue()).execute(
                msg.sender,
                normalizationFactors,
                remainingOperToExecute
            );
            unchecked {
                totalExecutionFee += executionFee;
                remainingOperToExecute -= operExecuted;
                bucketsCounter += 1;
            }
        }
        if (totalExecutionFee > 0) {
            // if execution fees were increased before the execution, the balance could not be enough
            // to pay the required, so, the recipient will receive everything that the contract has
            if (totalExecutionFee > address(this).balance) totalExecutionFee = address(this).balance;
            // solhint-disable-next-line avoid-low-level-calls
            (bool success, ) = executionFeeRecipient_.call{ value: totalExecutionFee }("");
            if (!success) revert ExecutionFeePaymentFailed();
        }
    }

    /**
     * @notice true if the some queue has at least one Operation ready to be executed
     */
    function readyToExecute() public view returns (bool) {
        for (uint256 j = 0; j < buckets.length; j = unchecked_inc(j)) {
            if (MocQueue(buckets[j].mocQueue()).readyToExecute()) return true;
        }
        return false;
    }

    // ------- Only Authorized Functions -------

    /**
     * @notice adds a new bucket
     * @param bucket_ address of the mocOperations implementation to interact with
     * @dev buckets should be added using the corresponding changer template, which
     *      should guarantee bucket is not already part of the solution and all its
     *      TPs exists on base bucket (normalization precondition)
     */
    function addBucket(MocOperations bucket_) external onlyAuthorizedChanger {
        if (bucketIndex[address(bucket_)].exists) revert BucketAlreadyExists();
        uint256 newBucketIndex = uint256(buckets.length);
        bucketIndex[address(bucket_)] = BucketIndex({ index: newBucketIndex, exists: true });

        buckets.push(bucket_);

        emit BucketAdded(newBucketIndex, address(bucket_));
    }

    /**
     * @notice sets maximum amount of operations per execution batch
     * @param maxOperPerBatch_ maximum amount of operations allowed on a batch to avoid going over
     * the block gas limit
     */
    function setMaxOperPerBatch(uint256 maxOperPerBatch_) external onlyAuthorizedChanger {
        maxOperPerBatch = maxOperPerBatch_;
    }

    // @notice used to receive executions fee payment
    /* solhint-disable-next-line no-empty-blocks */
    receive() external payable {}

    /**
     * @dev This empty reserved space is put in place to allow future versions to add new
     * variables without shifting down storage in the inheritance chain.
     * See https://docs.openzeppelin.com/contracts/4.x/upgradeable#storage_gaps
     */

    // Purposely left unused to save some state space to allow for future upgrades
    // slither-disable-next-line unused-state
    uint256[50] private __gap;
}
