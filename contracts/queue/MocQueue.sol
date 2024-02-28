// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.20;

import { MocQueueExecFees } from "./MocQueueExecFees.sol";
import { MocCore } from "../core/MocCore.sol";
import { MocCommons } from "../core/MocCommons.sol";
import { MocBaseBucket } from "../core/MocBaseBucket.sol";
import { MocOperations } from "../core/MocOperations.sol";
import { MocMultiCollateralGuard } from "../multiCollateral/MocMultiCollateralGuard.sol";
import { IERC20Upgradeable } from "@openzeppelin/contracts-upgradeable/token/ERC20/IERC20Upgradeable.sol";
import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";

/**
 * @title MocQueue: Allows queue Operation deferral execution processing
 */
contract MocQueue is MocQueueExecFees {
    // ------- Custom Errors -------
    error BucketAlreadyRegistered();
    error NotMocBucket();
    error NotMocMultiCollateralGuard();

    // ------- Events -------
    event OperationError(uint256 operId_, bytes4 errorCode_, string msg_);
    event UnhandledError(uint256 operId_, bytes reason_);

    event OperationQueued(address indexed bucket_, uint256 operId_, OperType operType_);
    event OperationExecuted(address indexed executor, uint256 indexed operId_);

    event TCMinted(
        address indexed sender_,
        address indexed recipient_,
        uint256 qTC_,
        uint256 qAC_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TCRedeemed(
        address indexed sender_,
        address indexed recipient_,
        uint256 qTC_,
        uint256 qAC_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TPMinted(
        address indexed tp_,
        address indexed sender_,
        address indexed recipient_,
        uint256 qTP_,
        uint256 qAC_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TPRedeemed(
        address indexed tp_,
        address indexed sender_,
        address indexed recipient_,
        uint256 qTP_,
        uint256 qAC_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TCandTPRedeemed(
        address indexed tp_,
        address indexed sender_,
        address indexed recipient_,
        uint256 qTC_,
        uint256 qTP_,
        uint256 qAC_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TCandTPMinted(
        address indexed tp_,
        address indexed sender_,
        address indexed recipient_,
        uint256 qTC_,
        uint256 qTP_,
        uint256 qAC_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TPSwappedForTP(
        address indexed tpFrom_,
        address tpTo_,
        address indexed sender_,
        address indexed recipient_,
        uint256 qTPfrom_,
        uint256 qTPto_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TPSwappedForTC(
        address indexed tp_,
        address indexed sender_,
        address indexed recipient_,
        uint256 qTP_,
        uint256 qTC_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );
    event TCSwappedForTP(
        address indexed tp_,
        address indexed sender_,
        address indexed recipient_,
        uint256 qTC_,
        uint256 qTP_,
        uint256 qACfee_,
        uint256 qFeeToken_,
        uint256 qACVendorMarkup_,
        uint256 qFeeTokenVendorMarkup_,
        address vendor_,
        uint256 operId_
    );

    // ------- Structs -------
    struct OperInfo {
        // Operation Type
        OperType operType;
        // block number on which the Operation was queued
        uint248 queuedBlk;
    }

    // ------- Storage -------

    // mocOperations bucket that would be able to queue
    MocOperations public mocOperations;
    // Amount of Operations created
    uint256 public operIdCount;
    // first operation to be executed
    uint256 public firstOperId;

    mapping(uint256 => MocCore.MintTCParams) public operationsMintTC;
    mapping(uint256 => MocCore.MintTPParams) public operationsMintTP;
    mapping(uint256 => MocCore.RedeemTCParams) public operationsRedeemTC;
    mapping(uint256 => MocCore.RedeemTPParams) public operationsRedeemTP;
    mapping(uint256 => MocCore.MintTCandTPParams) public operationsMintTCandTP;
    mapping(uint256 => MocCore.RedeemTCandTPParams) public operationsRedeemTCandTP;
    mapping(uint256 => MocCore.SwapTCforTPParams) public operationsSwapTCforTP;
    mapping(uint256 => MocCore.SwapTPforTCParams) public operationsSwapTPforTC;
    mapping(uint256 => MocCore.SwapTPforTPParams) public operationsSwapTPforTP;

    // OperId => Operation Type | block.number
    mapping(uint256 => OperInfo) public opersInfo;

    // min amount of blocks the Operation should wait in the Queue before execution
    uint256 public minOperWaitingBlk;

    // ------- Modifiers -------
    /// @notice functions with this modifier can be called only by MocMultiCollateralGuard contract
    modifier onlyMocMultiCollateralGuard() {
        if (msg.sender != address(mocMultiCollateralGuard)) revert NotMocMultiCollateralGuard();
        _;
    }

    /// @notice functions with this modifier can be called only by Moc Bucket contract
    modifier onlyMocBucket() {
        if (msg.sender != address(mocOperations)) revert NotMocBucket();
        _;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    // ------- Initializer -------

    function initialize(
        address governor_,
        address pauser_,
        MocMultiCollateralGuard mocMultiCollateralGuard_,
        uint256 minOperWaitingBlk_,
        InitializeMocQueueExecFeesParams calldata mocQueueExecFeesParams_
    ) external initializer {
        __MocUpgradable_init(governor_, pauser_);
        __MocQueueExecFees_init(mocQueueExecFeesParams_);
        minOperWaitingBlk = minOperWaitingBlk_;
        mocMultiCollateralGuard = mocMultiCollateralGuard_;
    }

    // ------- Internal Functions -------

    /**
     * @notice hook after mintedTC Operation execution, emits the TCMinted event
     * @param operId_ Identifier to track the Operation lifecycle
     * @param params_ TCMint params
     * @param qACtotalNeeded_ amount of AC used to mint qTC
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTCMinted(
        uint256 operId_,
        MocCore.MintTCParams memory params_,
        uint256 qACtotalNeeded_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TCMinted(
            params_.sender,
            params_.recipient,
            params_.qTC,
            qACtotalNeeded_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice hook after redeemTC Operation execution, emits the TCRedeemed event
     * @param operId_ Identifier to track the Operation lifecycle
     * @param params_ mintTCto function params
     * @param qACRedeemed_ amount of AC redeemed
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTCRedeemed(
        uint256 operId_,
        MocCore.RedeemTCParams memory params_,
        uint256 qACRedeemed_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TCRedeemed(
            params_.sender,
            params_.recipient,
            params_.qTC,
            qACRedeemed_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice hook after mintTP Operation is executed, emits the TPMinted event
     * @param operId_ Identifier to track the Operation lifecycle
     * @param params_ mintTP functions params
     * @param qACtotalNeeded_ amount of AC needed to mint qTP
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTPMinted(
        uint256 operId_,
        MocCore.MintTPParams memory params_,
        uint256 qACtotalNeeded_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TPMinted(
            params_.tp,
            params_.sender,
            params_.recipient,
            params_.qTP,
            qACtotalNeeded_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice Hook after the TP is redeemed, with operation information result
     * @param operId_ operation id
     * @param params_ redeemTPto function params
     * @param qACRedeemed_ amount of AC redeemed
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTPRedeemed(
        uint256 operId_,
        MocCore.RedeemTPParams memory params_,
        uint256 qACRedeemed_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TPRedeemed(
            params_.tp,
            params_.sender,
            params_.recipient,
            params_.qTP,
            qACRedeemed_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice Hook after the TC and TP are minted, with operation information result
     * @param operId_ operation id
     * @param params_ mintTCandTPto function params
     * @param qTCMinted_ amount of qTC minted for the given qTP
     * @param qACtotalNeeded_ total amount of AC needed to mint qTC and qTP
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTCandTPMinted(
        uint256 operId_,
        MocCore.MintTCandTPParams memory params_,
        uint256 qTCMinted_,
        uint256 qACtotalNeeded_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TCandTPMinted(
            params_.tp,
            params_.sender,
            params_.recipient,
            qTCMinted_,
            params_.qTP,
            qACtotalNeeded_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice Hook after the TC and TP are redeemed, with operation information result
     * @param operId_ operation id
     * @param params_ redeemTCandTPto function params
     * @param qTPRedeemed_ total amount of TP redeemed
     * @param qACRedeemed_ total amount of AC redeemed
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTCandTPRedeemed(
        uint256 operId_,
        MocCore.RedeemTCandTPParams memory params_,
        uint256 qTPRedeemed_,
        uint256 qACRedeemed_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TCandTPRedeemed(
            params_.tp,
            params_.sender,
            params_.recipient,
            params_.qTC,
            qTPRedeemed_,
            qACRedeemed_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice Hook after the TC is swapped for TP, with operation information result
     * @param operId_ operation id
     * @param params_ swapTCforTP function params
     * @param qTPMinted_ total amount of TP swapped
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTCforTPSwapped(
        uint256 operId_,
        MocCore.SwapTCforTPParams memory params_,
        uint256 qTPMinted_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TCSwappedForTP(
            params_.tp,
            params_.sender,
            params_.recipient,
            params_.qTC,
            qTPMinted_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice Hook after the TP is swapped for TC, with operation information result
     * @param operId_ operation id
     * @param params_ swapTPforTC function params
     * @param qTCMinted_ total amount of TC minted
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTPforTCSwapped(
        uint256 operId_,
        MocCore.SwapTPforTCParams memory params_,
        uint256 qTCMinted_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TPSwappedForTC(
            params_.tp,
            params_.sender,
            params_.recipient,
            params_.qTP,
            qTCMinted_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice Hook after the TP is swapped for another TP, with operation information result
     * @param operId_ operation id
     * @param params_ swapTPforTP function params
     * @param qTPMinted_ total amount of TP `iTo` minted
     * @param feeCalcs_ platform fee detail breakdown
     */
    function _onDeferredTPforTPSwapped(
        uint256 operId_,
        MocCore.SwapTPforTPParams memory params_,
        uint256 qTPMinted_,
        MocCore.FeeCalcs memory feeCalcs_
    ) internal {
        emit TPSwappedForTP(
            params_.tpFrom,
            params_.tpTo,
            params_.sender,
            params_.recipient,
            params_.qTP,
            qTPMinted_,
            feeCalcs_.qACFee,
            feeCalcs_.qFeeToken,
            feeCalcs_.qACVendorMarkup,
            feeCalcs_.qFeeTokenVendorMarkup,
            params_.vendor,
            operId_
        );
    }

    /**
     * @notice Executes mint TC handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @return executed true if the Operations was executed
     *
     * May emit {TCMinted, OperationError, UnhandledError} events
     */
    function _executeMintTC(MocOperations bucket_, uint256 operId_) internal virtual returns (bool executed) {
        MocCore.MintTCParams memory params = operationsMintTC[operId_];
        try bucket_.execMintTC(params) returns (uint256 _qACtotalNeeded, uint256, MocCore.FeeCalcs memory _feeCalcs) {
            _onDeferredTCMinted(operId_, params, _qACtotalNeeded, _feeCalcs);
        } catch (bytes memory returnData) {
            // TODO: analyze if it's necessary to decode error params, returnData needs to be
            // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
            bytes4 errorSelector = bytes4(returnData);
            if (errorSelector == MocCommons.InsufficientQacSent.selector) {
                emit OperationError(operId_, errorSelector, "Insufficient qac sent");
            } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                emit OperationError(operId_, errorSelector, "Low coverage");
            } else emit UnhandledError(operId_, returnData);

            // On a failed Operation, we unlock user funds
            bucket_.unlockACInPending(params.sender, params.qACmax);
        }
        // we delete the operation params when executed
        delete operationsMintTC[operId_];
        return true;
    }

    /**
     * @notice Executes redeem TC handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @param normFactors_ array of normalization factors [PREC]
     * @return executed true if the Operations was executed
     *
     * May emit {TCRedeemed, OperationError, UnhandledError} events
     */
    function _executeRedeemTC(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal virtual returns (bool executed) {
        MocCore.RedeemTCParams memory params = operationsRedeemTC[operId_];
        MocMultiCollateralGuard mocGuard = mocMultiCollateralGuard;
        bool unlockFunds = false;
        if (mocGuard.evalCoverage(normFactors_) == false) {
            unlockFunds = true;
            emit OperationError(operId_, MocBaseBucket.LowCoverage.selector, "Low coverage");
        } else {
            uint256 tcAvailableToRedeem = mocGuard.calcRealTCAvailableToRedeem(bucket_, normFactors_);
            try bucket_.execRedeemTC(params, tcAvailableToRedeem) returns (
                uint256 _qACRedeemed,
                uint256,
                MocCore.FeeCalcs memory _feeCalcs
            ) {
                _onDeferredTCRedeemed(operId_, params, _qACRedeemed, _feeCalcs);
            } catch (bytes memory returnData) {
                unlockFunds = true;
                // TODO: analyze if it's necessary to decode error params, returnData needs to be
                // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
                bytes4 errorSelector = bytes4(returnData);
                if (errorSelector == MocCommons.InsufficientTCtoRedeem.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient tc to redeem");
                } else if (errorSelector == MocCommons.QacBelowMinimumRequired.selector) {
                    emit OperationError(operId_, errorSelector, "qAC below minimum required");
                } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                    emit OperationError(operId_, errorSelector, "Low coverage");
                } else emit UnhandledError(operId_, returnData);
            }
        }
        if (unlockFunds) {
            // On a failed Operation, we unlock user funds
            bucket_.unlockTCInPending(params.sender, params.qTC);
        }
        // we delete the operation params when executed
        delete operationsRedeemTC[operId_];
        return true;
    }

    /**
     * @notice Executes mint TP handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @param normFactors_ array of normalization factors [PREC]
     * @return executed true if the Operations was executed
     *
     * May emit {TPMinted, OperationError, UnhandledError} events
     */
    function _executeMintTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal virtual returns (bool executed) {
        MocCore.MintTPParams memory params = operationsMintTP[operId_];
        MocMultiCollateralGuard mocGuard = mocMultiCollateralGuard;
        bool unlockFunds = false;
        if (mocGuard.evalCoverage(normFactors_) == false) {
            unlockFunds = true;
            emit OperationError(operId_, MocBaseBucket.LowCoverage.selector, "Low coverage");
        } else {
            uint256 realTPAvailableToMint = mocGuard.getRealTPAvailableToMint(bucket_, params.tp);
            try bucket_.execMintTP(params, realTPAvailableToMint) returns (
                uint256 _qACtotalNeeded,
                uint256,
                MocCore.FeeCalcs memory _feeCalcs
            ) {
                _onDeferredTPMinted(operId_, params, _qACtotalNeeded, _feeCalcs);
            } catch (bytes memory returnData) {
                unlockFunds = true;
                // TODO: analyze if it's necessary to decode error params, returnData needs to be
                // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
                bytes4 errorSelector = bytes4(returnData);
                if (errorSelector == MocCommons.MaxFluxCapacitorOperationReached.selector) {
                    // this error is handled to stop the batch execution, so the operation can be executed again
                    // after blocks pass and the flux capacitor is free again
                    emit OperationError(operId_, errorSelector, "Max flux capacitor operation reached");
                    return false;
                } else if (errorSelector == MocCommons.InsufficientTPtoMint.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient tp to mint");
                } else if (errorSelector == MocCommons.InsufficientQacSent.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient qac sent");
                } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                    emit OperationError(operId_, errorSelector, "Low coverage");
                } else emit UnhandledError(operId_, returnData);
            }
        }
        if (unlockFunds) {
            // On a failed Operation, we unlock user funds
            bucket_.unlockACInPending(params.sender, params.qACmax);
        }
        // we delete the operation params when executed
        delete operationsMintTP[operId_];
        return true;
    }

    /**
     * @notice Executes redeem TP handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @return executed true if the Operations was executed
     *
     * May emit {TPRedeemed, OperationError, UnhandledError} events
     */
    function _executeRedeemTP(MocOperations bucket_, uint256 operId_) internal virtual returns (bool executed) {
        MocCore.RedeemTPParams memory params = operationsRedeemTP[operId_];
        try bucket_.execRedeemTP(params) returns (uint256 _qACRedeemed, uint256, MocCore.FeeCalcs memory _feeCalcs) {
            _onDeferredTPRedeemed(operId_, params, _qACRedeemed, _feeCalcs);
        } catch (bytes memory returnData) {
            // TODO: analyze if it's necessary to decode error params, returnData needs to be
            // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
            bytes4 errorSelector = bytes4(returnData);
            if (errorSelector == MocCommons.MaxFluxCapacitorOperationReached.selector) {
                // this error is handled to stop the batch execution, so the operation can be executed again
                // after blocks pass and the flux capacitor is free again
                emit OperationError(operId_, errorSelector, "Max flux capacitor operation reached");
                return false;
            } else if (errorSelector == MocCommons.QacBelowMinimumRequired.selector) {
                emit OperationError(operId_, errorSelector, "qAC below minimum required");
            } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                emit OperationError(operId_, errorSelector, "Low coverage");
            } else emit UnhandledError(operId_, returnData);

            // On a failed Operation, we unlock user funds
            bucket_.unlockTPInPending(params.sender, IERC20Upgradeable(params.tp), params.qTP);
        }
        // we delete the operation params when executed
        delete operationsRedeemTP[operId_];
        return true;
    }

    /**
     * @notice Executes mint TC and TP handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @return executed true if the Operations was executed
     *
     * May emit {TCandTPMinted, OperationError, UnhandledError} events
     */
    function _executeMintTCandTP(MocOperations bucket_, uint256 operId_) internal virtual returns (bool executed) {
        MocCore.MintTCandTPParams memory params = operationsMintTCandTP[operId_];
        try bucket_.execMintTCandTP(params) returns (
            uint256 _qACtotalNeeded,
            uint256 _qTcMinted,
            uint256,
            MocCore.FeeCalcs memory _feeCalcs
        ) {
            _onDeferredTCandTPMinted(operId_, params, _qTcMinted, _qACtotalNeeded, _feeCalcs);
        } catch (bytes memory returnData) {
            // TODO: analyze if it's necessary to decode error params, returnData needs to be
            // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
            bytes4 errorSelector = bytes4(returnData);
            if (errorSelector == MocCommons.MaxFluxCapacitorOperationReached.selector) {
                // this error is handled to stop the batch execution, so the operation can be executed again
                // after blocks pass and the flux capacitor is free again
                emit OperationError(operId_, errorSelector, "Max flux capacitor operation reached");
                return false;
            } else if (errorSelector == MocCommons.InsufficientQacSent.selector) {
                emit OperationError(operId_, errorSelector, "Insufficient qac sent");
            } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                emit OperationError(operId_, errorSelector, "Low coverage");
            } else emit UnhandledError(operId_, returnData);

            // On a failed Operation, we unlock user funds
            bucket_.unlockACInPending(params.sender, params.qACmax);
        }
        // we delete the operation params when executed
        delete operationsMintTCandTP[operId_];
        return true;
    }

    /**
     * @notice Executes redeem TC and TP handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @param normFactors_ array of normalization factors [PREC]
     * @return executed true if the Operations was executed
     *
     * May emit {TCandTPRedeemed, OperationError, UnhandledError} events
     */
    function _executeRedeemTCandTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal virtual returns (bool executed) {
        MocCore.RedeemTCandTPParams memory params = operationsRedeemTCandTP[operId_];
        MocMultiCollateralGuard mocGuard = mocMultiCollateralGuard;
        uint256 combinedCglb = mocGuard.calcCombinedCglb(normFactors_);
        uint256 combinedCtargemaCA = mocGuard.calcCombinedCtargemaCA(normFactors_);
        try bucket_.execRedeemTCandTP(params, combinedCglb, combinedCtargemaCA) returns (
            uint256 _qACRedeemed,
            uint256 _qTPRedeemed,
            uint256,
            MocCore.FeeCalcs memory _feeCalcs
        ) {
            _onDeferredTCandTPRedeemed(operId_, params, _qTPRedeemed, _qACRedeemed, _feeCalcs);
        } catch (bytes memory returnData) {
            // TODO: analyze if it's necessary to decode error params, returnData needs to be
            // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
            bytes4 errorSelector = bytes4(returnData);
            if (errorSelector == MocCommons.MaxFluxCapacitorOperationReached.selector) {
                // this error is handled to stop the batch execution, so the operation can be executed again
                // after blocks pass and the flux capacitor is free again
                emit OperationError(operId_, errorSelector, "Max flux capacitor operation reached");
                return false;
            } else if (errorSelector == MocCommons.InsufficientQtpSent.selector) {
                emit OperationError(operId_, errorSelector, "Insufficient tp sent");
            } else if (errorSelector == MocCommons.QacBelowMinimumRequired.selector) {
                emit OperationError(operId_, errorSelector, "qAC below minimum required");
            } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                emit OperationError(operId_, errorSelector, "Low coverage");
            } else emit UnhandledError(operId_, returnData);

            // On a failed Operation, we unlock user funds
            bucket_.unlockTPInPending(params.sender, IERC20Upgradeable(params.tp), params.qTP);
            bucket_.unlockTCInPending(params.sender, params.qTC);
        }
        // we delete the operation params when executed
        delete operationsRedeemTCandTP[operId_];
        return true;
    }

    /**
     * @notice Executes swap TC for TP handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @param normFactors_ array of normalization factors [PREC]
     * @return executed true if the Operations was executed
     *
     * May emit {TCforTPSwapped, OperationError, UnhandledError} events
     */
    function _executeSwapTCforTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal virtual returns (bool executed) {
        MocCore.SwapTCforTPParams memory params = operationsSwapTCforTP[operId_];
        MocMultiCollateralGuard mocGuard = mocMultiCollateralGuard;
        bool unlockFunds = false;
        if (mocGuard.evalCoverage(normFactors_) == false) {
            unlockFunds = true;
            emit OperationError(operId_, MocBaseBucket.LowCoverage.selector, "Low coverage");
        } else {
            uint256 realTCAvailableToRedeem = mocGuard.calcRealTCAvailableToRedeem(bucket_, normFactors_);
            uint256 realTPAvailableToMint = mocGuard.getRealTPAvailableToMint(bucket_, params.tp);
            try bucket_.execSwapTCforTP(params, realTCAvailableToRedeem, realTPAvailableToMint) returns (
                uint256,
                uint256 qTPMinted,
                uint256,
                MocCore.FeeCalcs memory feeCalcs
            ) {
                _onDeferredTCforTPSwapped(operId_, params, qTPMinted, feeCalcs);
            } catch (bytes memory returnData) {
                unlockFunds = true;
                // TODO: analyze if it's necessary to decode error params, returnData needs to be
                // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
                bytes4 errorSelector = bytes4(returnData);
                if (errorSelector == MocCommons.MaxFluxCapacitorOperationReached.selector) {
                    // this error is handled to stop the batch execution, so the operation can be executed again
                    // after blocks pass and the flux capacitor is free again
                    emit OperationError(operId_, errorSelector, "Max flux capacitor operation reached");
                    return false;
                } else if (errorSelector == MocCommons.InsufficientTCtoRedeem.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient tc to redeem");
                } else if (errorSelector == MocCommons.InsufficientTPtoMint.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient tp to mint");
                } else if (errorSelector == MocCommons.InsufficientQacSent.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient qac sent");
                } else if (errorSelector == MocCommons.QtpBelowMinimumRequired.selector) {
                    emit OperationError(operId_, errorSelector, "qTp below minimum required");
                } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                    emit OperationError(operId_, errorSelector, "Low coverage");
                } else emit UnhandledError(operId_, returnData);
            }
        }
        if (unlockFunds) {
            // On a failed Operation, we unlock user funds
            bucket_.unlockTCInPending(params.sender, params.qTC);
            bucket_.unlockACInPending(params.sender, params.qACmax);
        }
        // we delete the operation params when executed
        delete operationsSwapTCforTP[operId_];
        return true;
    }

    /**
     * @notice Executes swap TP for TC handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @return executed true if the Operations was executed
     *
     * May emit {TPforTCSwapped, OperationError, UnhandledError} events
     */
    function _executeSwapTPforTC(MocOperations bucket_, uint256 operId_) internal virtual returns (bool executed) {
        MocCore.SwapTPforTCParams memory params = operationsSwapTPforTC[operId_];
        try bucket_.execSwapTPforTC(params) returns (
            uint256,
            uint256 qTCMinted,
            uint256,
            MocCore.FeeCalcs memory feeCalcs
        ) {
            _onDeferredTPforTCSwapped(operId_, params, qTCMinted, feeCalcs);
        } catch (bytes memory returnData) {
            // TODO: analyze if it's necessary to decode error params, returnData needs to be
            // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
            bytes4 errorSelector = bytes4(returnData);
            if (errorSelector == MocCommons.MaxFluxCapacitorOperationReached.selector) {
                // this error is handled to stop the batch execution, so the operation can be executed again
                // after blocks pass and the flux capacitor is free again
                emit OperationError(operId_, errorSelector, "Max flux capacitor operation reached");
                return false;
            } else if (errorSelector == MocCommons.InsufficientQacSent.selector) {
                emit OperationError(operId_, errorSelector, "Insufficient qac sent");
            } else if (errorSelector == MocCommons.QtcBelowMinimumRequired.selector) {
                emit OperationError(operId_, errorSelector, "qTc below minimum required");
            } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                emit OperationError(operId_, errorSelector, "Low coverage");
            } else emit UnhandledError(operId_, returnData);

            // On a failed Operation, we unlock user funds
            bucket_.unlockTPInPending(params.sender, IERC20Upgradeable(params.tp), params.qTP);
            bucket_.unlockACInPending(params.sender, params.qACmax);
        }
        // we delete the operation params when executed
        delete operationsSwapTPforTC[operId_];
        return true;
    }

    /**
     * @notice Executes swap TP for TP handling any error
     * @param bucket_ bucket that is intended to operate
     * @param operId_ operation id
     * @param normFactors_ array of normalization factors [PREC]
     * @return executed true if the Operations was executed
     *
     * May emit {TPforTPSwapped, OperationError, UnhandledError} events
     */
    function _executeSwapTPforTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal virtual returns (bool executed) {
        MocCore.SwapTPforTPParams memory params = operationsSwapTPforTP[operId_];
        MocMultiCollateralGuard mocGuard = mocMultiCollateralGuard;
        bool unlockFunds = false;
        // we need to check coverage because target TP is weaker and combined ctargemaCA will increase
        bool ctargemaTPRelation = bucket_.calcCtargemaTP(params.tpTo) > bucket_.calcCtargemaTP(params.tpFrom);
        if (ctargemaTPRelation && !mocGuard.evalCoverage(normFactors_)) {
            unlockFunds = true;
            emit OperationError(operId_, MocBaseBucket.LowCoverage.selector, "Low coverage");
        } else {
            uint256 realTPAvailableToMint = mocGuard.getRealTPAvailableToMint(bucket_, params.tpTo);
            try bucket_.execSwapTPforTP(params, realTPAvailableToMint, ctargemaTPRelation) returns (
                uint256,
                uint256 qTPMinted,
                uint256,
                MocCore.FeeCalcs memory feeCalcs
            ) {
                _onDeferredTPforTPSwapped(operId_, params, qTPMinted, feeCalcs);
            } catch (bytes memory returnData) {
                unlockFunds = true;
                // TODO: analyze if it's necessary to decode error params, returnData needs to be
                // padded/shifted as decode only takes bytes32 chunks and error selector is just 4 bytes.
                bytes4 errorSelector = bytes4(returnData);
                if (errorSelector == MocCommons.InsufficientTPtoMint.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient tp to mint");
                } else if (errorSelector == MocCommons.InsufficientQacSent.selector) {
                    emit OperationError(operId_, errorSelector, "Insufficient qac sent");
                } else if (errorSelector == MocCommons.QtpBelowMinimumRequired.selector) {
                    emit OperationError(operId_, errorSelector, "qTp below minimum required");
                } else if (errorSelector == MocBaseBucket.LowCoverage.selector) {
                    emit OperationError(operId_, errorSelector, "Low coverage");
                } else emit UnhandledError(operId_, returnData);
            }
        }
        if (unlockFunds) {
            // On a failed Operation, we unlock user funds
            bucket_.unlockTPInPending(params.sender, IERC20Upgradeable(params.tpFrom), params.qTP);
            bucket_.unlockACInPending(params.sender, params.qACmax);
        }
        // we delete the operation params when executed
        delete operationsSwapTPforTP[operId_];
        return true;
    }

    /**
     * @notice executes the given Operation by the `operId_`
     * @dev does not revert on Operation failure, throws Process and Error
     * events according to the Oper type and result
     * @param operId_ Identifier for the Operation to be executed
     * @param bucket_ bucket that is intended to operate
     * @param normFactors_ array of normalization factors [PREC]
     * @return executed true if the Operations was executed
     * @return executionFee execution fees corresponding to this Operation
     */
    function _execute(
        uint256 operId_,
        uint256 limitBlk,
        MocOperations bucket_,
        uint256[] memory normFactors_
    ) internal returns (bool executed, uint256 executionFee) {
        OperInfo memory operInfo = opersInfo[operId_];
        if (operInfo.queuedBlk > limitBlk) {
            executed = false;
            executionFee = 0;
        } else if (operInfo.operType == OperType.mintTC) {
            executed = _executeMintTC(bucket_, operId_);
            executionFee = execFee[OperType.mintTC];
        } else if (operInfo.operType == OperType.redeemTC) {
            executed = _executeRedeemTC(bucket_, operId_, normFactors_);
            executionFee = execFee[OperType.redeemTC];
        } else if (operInfo.operType == OperType.mintTP) {
            executed = _executeMintTP(bucket_, operId_, normFactors_);
            executionFee = execFee[OperType.mintTP];
        } else if (operInfo.operType == OperType.redeemTP) {
            executed = _executeRedeemTP(bucket_, operId_);
            executionFee = execFee[OperType.redeemTP];
        } else if (operInfo.operType == OperType.mintTCandTP) {
            executed = _executeMintTCandTP(bucket_, operId_);
            executionFee = execFee[OperType.mintTCandTP];
        } else if (operInfo.operType == OperType.redeemTCandTP) {
            executed = _executeRedeemTCandTP(bucket_, operId_, normFactors_);
            executionFee = execFee[OperType.redeemTCandTP];
        } else if (operInfo.operType == OperType.swapTCforTP) {
            executed = _executeSwapTCforTP(bucket_, operId_, normFactors_);
            executionFee = execFee[OperType.swapTCforTP];
        } else if (operInfo.operType == OperType.swapTPforTC) {
            executed = _executeSwapTPforTC(bucket_, operId_);
            executionFee = execFee[OperType.swapTPforTC];
        } else if (operInfo.operType == OperType.swapTPforTP) {
            executed = _executeSwapTPforTP(bucket_, operId_, normFactors_);
            executionFee = execFee[OperType.swapTPforTP];
        }
        if (executed) delete opersInfo[operId_];
        return (executed, executionFee);
    }

    // ------- External Functions -------

    /**
     * @notice executes operation on a batch, controlled by MocMultiCollateralGuard contract
     * @dev does not revert on Operation failure, throws Process and Error
     * events according to the Oper type and result
     * @param executor_ executor address
     * @param normFactors_ array of normalization factors [PREC]
     * @param maxOperPerBatch_ max amount of operations allowed to be executed
     * @return totalExecutionFee total amount of execution fee to be sent to the execution fee recipient
     * @return totalOperExecuted total amount of operations executed
     */
    function execute(
        address executor_,
        uint256[] calldata normFactors_,
        uint256 maxOperPerBatch_
    ) external onlyMocMultiCollateralGuard returns (uint256 totalExecutionFee, uint256 totalOperExecuted) {
        uint256 operId = firstOperId;
        uint256 lastOperId;
        uint256 limitBlk;
        unchecked {
            lastOperId = Math.min(operIdCount, operId + maxOperPerBatch_);
            limitBlk = block.number - minOperWaitingBlk;
        }
        MocOperations bucket = mocOperations;
        // loop through all pending Operations
        while (operId < lastOperId) {
            (bool executed, uint256 executionFee) = _execute(operId, limitBlk, bucket, normFactors_);
            if (executed) {
                emit OperationExecuted(executor_, operId);
                operId = unchecked_inc(operId);
                unchecked {
                    totalExecutionFee += executionFee;
                }
            } else {
                break;
            }
        }
        unchecked {
            totalOperExecuted = operId - firstOperId;
        }
        // Define new reference to queue beginning
        firstOperId = operId;
    }

    /**
     * @notice registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueMintTC(
        MocCore.MintTCParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.mintTC]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.mintTC, uint248(block.number));
        operationsMintTC[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.mintTC);
        operIdCount++;
    }

    /**
     * @notice registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueRedeemTC(
        MocCore.RedeemTCParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.redeemTC]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.redeemTC, uint248(block.number));
        operationsRedeemTC[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.redeemTC);
        operIdCount++;
    }

    /**
     * @notice registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueMintTP(
        MocCore.MintTPParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.mintTP]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.mintTP, uint248(block.number));
        operationsMintTP[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.mintTP);
        operIdCount++;
    }

    /**
     * @notice Registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueRedeemTP(
        MocCore.RedeemTPParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.redeemTP]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.redeemTP, uint248(block.number));
        operationsRedeemTP[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.redeemTP);
        operIdCount++;
    }

    /**
     * @notice Registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueMintTCandTP(
        MocCore.MintTCandTPParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.mintTCandTP]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.mintTCandTP, uint248(block.number));
        operationsMintTCandTP[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.mintTCandTP);
        operIdCount++;
    }

    /**
     * @notice Registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueRedeemTCandTP(
        MocCore.RedeemTCandTPParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.redeemTCandTP]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.redeemTCandTP, uint248(block.number));
        operationsRedeemTCandTP[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.redeemTCandTP);
        operIdCount++;
    }

    /**
     * @notice Registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueSwapTCforTP(
        MocCore.SwapTCforTPParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.swapTCforTP]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.swapTCforTP, uint248(block.number));
        operationsSwapTCforTP[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.swapTCforTP);
        operIdCount++;
    }

    /**
     * @notice Registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueSwapTPforTC(
        MocCore.SwapTPforTCParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.swapTPforTC]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.swapTPforTC, uint248(block.number));
        operationsSwapTPforTC[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.swapTPforTC);
        operIdCount++;
    }

    /**
     * @notice Registered enqueuer can queue an Operations
     * @return operId Identifier to track the Operation lifecycle
     */
    function queueSwapTPforTP(
        MocCore.SwapTPforTPParams calldata params
    ) external payable notPaused onlyMocBucket returns (uint256 operId) {
        _transferExecFee(execFee[OperType.swapTPforTP]);
        operId = operIdCount;
        opersInfo[operId] = OperInfo(OperType.swapTPforTP, uint248(block.number));
        operationsSwapTPforTP[operId] = params;
        emit OperationQueued(msg.sender, operId, OperType.swapTPforTP);
        operIdCount++;
    }

    /**
     * @notice true if the queue is empty
     */
    function isEmpty() public view override returns (bool) {
        return firstOperId == operIdCount;
    }

    /**
     * @notice true if the queue has at least one Operation ready to be executed
     */
    function readyToExecute() public view returns (bool) {
        if (isEmpty()) return false;
        OperInfo memory operInfo = opersInfo[firstOperId];
        return (operInfo.queuedBlk <= block.number - minOperWaitingBlk);
    }

    // ------- Only Authorized Changer Functions -------

    /**
     * @notice sets Moc Queue minimum operation waiting blocks
     * @param minOperWaitingBlk_ minimum amount of blocks an operation needs to remain in the
     * queue before it can be executed
     */
    function setMinOperWaitingBlk(uint128 minOperWaitingBlk_) external onlyAuthorizedChanger {
        minOperWaitingBlk = minOperWaitingBlk_;
    }

    /**
     * @notice sets MocMultiCollateralGuard contract address
     * @param mocMultiCollateralGuardAddress_ new MocMultiCollateralGuard contract address
     */
    function setMocMultiCollateralGuard(
        MocMultiCollateralGuard mocMultiCollateralGuardAddress_
    ) external onlyAuthorizedChanger {
        mocMultiCollateralGuard = mocMultiCollateralGuardAddress_;
    }

    /**
     * @notice registers the mocOperations bucket that would operate over this queue
     * @param bucket_ address of the mocOperations implementation to interact with
     */
    function registerBucket(MocOperations bucket_) external onlyAuthorizedChanger {
        if (address(mocOperations) != address(0)) revert BucketAlreadyRegistered();
        mocOperations = bucket_;
    }

    /**
     * @dev This empty reserved space is put in place to allow future versions to add new
     * variables without shifting down storage in the inheritance chain.
     * See https://docs.openzeppelin.com/contracts/4.x/upgradeable#storage_gaps
     */
    uint256[50] private __gap;
}
