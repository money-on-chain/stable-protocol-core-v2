// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.20;

import { MocQueue, MocCore, MocOperations } from "../queue/MocQueue.sol";
import { UpgradableMock } from "./upgradeability/MocUpgradeMocks.sol";
import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";

/**
 * @title MocQueueMock: Allows Deferral execution without error handling
 * @dev Intended to allow Deferral testing using behaviors, including error tests
 */
contract MocQueueMock is MocQueue, UpgradableMock {
    error LowCoverage(uint256 cglb_, uint256 covThrld_);

    function _executeMintTC(MocOperations bucket_, uint256 operId_) internal override returns (bool executed) {
        MocCore.MintTCParams memory params = operationsMintTC[operId_];
        delete operationsMintTC[operId_];
        (uint256 _qACtotalNeeded, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execMintTC(params);
        _onDeferredTCMinted(operId_, params, _qACtotalNeeded, _feeCalcs);
        return true;
    }

    function _executeRedeemTC(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal override returns (bool executed) {
        MocCore.RedeemTCParams memory params = operationsRedeemTC[operId_];
        delete operationsRedeemTC[operId_];
        uint256 combinedCglb = mocMultiCollateralGuard.calcCombinedCglb(normFactors_);
        uint256 combinedCtargemaCA = mocMultiCollateralGuard.calcCombinedCtargemaCA(normFactors_);
        if (mocMultiCollateralGuard.evalCoverage(normFactors_) == false)
            revert LowCoverage(combinedCglb, combinedCtargemaCA);
        (uint256 _qACRedeemed, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execRedeemTC(
            params,
            mocMultiCollateralGuard.calcRealTCAvailableToRedeem(bucket_, normFactors_)
        );
        _onDeferredTCRedeemed(operId_, params, _qACRedeemed, _feeCalcs);
        return true;
    }

    function _executeMintTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal override returns (bool executed) {
        MocCore.MintTPParams memory params = operationsMintTP[operId_];
        delete operationsMintTP[operId_];
        uint256 combinedCglb = mocMultiCollateralGuard.calcCombinedCglb(normFactors_);
        uint256 combinedCtargemaCA = mocMultiCollateralGuard.calcCombinedCtargemaCA(normFactors_);
        if (mocMultiCollateralGuard.evalCoverage(normFactors_) == false)
            revert LowCoverage(combinedCglb, combinedCtargemaCA);
        (uint256 _qACtotalNeeded, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execMintTP(
            params,
            mocMultiCollateralGuard.getRealTPAvailableToMint(bucket_, params.tp)
        );
        _onDeferredTPMinted(operId_, params, _qACtotalNeeded, _feeCalcs);
        return true;
    }

    function _executeRedeemTP(MocOperations bucket_, uint256 operId_) internal override returns (bool executed) {
        MocCore.RedeemTPParams memory params = operationsRedeemTP[operId_];
        delete operationsRedeemTP[operId_];
        (uint256 _qACRedeemed, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execRedeemTP(params);
        _onDeferredTPRedeemed(operId_, params, _qACRedeemed, _feeCalcs);
        return true;
    }

    function _executeMintTCandTP(MocOperations bucket_, uint256 operId_) internal override returns (bool executed) {
        MocCore.MintTCandTPParams memory params = operationsMintTCandTP[operId_];
        delete operationsMintTCandTP[operId_];
        (uint256 _qACtotalNeeded, uint256 _qTPMinted, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execMintTCandTP(
            params
        );
        _onDeferredTCandTPMinted(operId_, params, _qTPMinted, _qACtotalNeeded, _feeCalcs);
        return true;
    }

    function _executeRedeemTCandTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal override returns (bool executed) {
        MocCore.RedeemTCandTPParams memory params = operationsRedeemTCandTP[operId_];
        delete operationsRedeemTCandTP[operId_];
        uint256 combinedCglb = mocMultiCollateralGuard.calcCombinedCglb(normFactors_);
        uint256 combinedCtargemaCA = mocMultiCollateralGuard.calcCombinedCtargemaCA(normFactors_);
        (uint256 _qACRedeemed, uint256 _qTPRedeemed, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execRedeemTCandTP(
            params,
            Math.min(combinedCglb, combinedCtargemaCA)
        );
        _onDeferredTCandTPRedeemed(operId_, params, _qTPRedeemed, _qACRedeemed, _feeCalcs);
        return true;
    }

    function _executeSwapTCforTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal override returns (bool executed) {
        MocCore.SwapTCforTPParams memory params = operationsSwapTCforTP[operId_];
        delete operationsSwapTCforTP[operId_];
        uint256 combinedCglb = mocMultiCollateralGuard.calcCombinedCglb(normFactors_);
        uint256 combinedCtargemaCA = mocMultiCollateralGuard.calcCombinedCtargemaCA(normFactors_);
        if (mocMultiCollateralGuard.evalCoverage(normFactors_) == false)
            revert LowCoverage(combinedCglb, combinedCtargemaCA);
        (, uint256 qTPMinted, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execSwapTCforTP(
            params,
            mocMultiCollateralGuard.getRealTCAvailableToRedeem(bucket_),
            mocMultiCollateralGuard.getRealTPAvailableToMint(bucket_, params.tp)
        );
        _onDeferredTCforTPSwapped(operId_, params, qTPMinted, _feeCalcs);
        return true;
    }

    function _executeSwapTPforTC(MocOperations bucket_, uint256 operId_) internal override returns (bool executed) {
        MocCore.SwapTPforTCParams memory params = operationsSwapTPforTC[operId_];
        delete operationsSwapTPforTC[operId_];
        (, uint256 qTCMinted, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execSwapTPforTC(params);
        _onDeferredTPforTCSwapped(operId_, params, qTCMinted, _feeCalcs);
        return true;
    }

    function _executeSwapTPforTP(
        MocOperations bucket_,
        uint256 operId_,
        uint256[] memory normFactors_
    ) internal override returns (bool executed) {
        MocCore.SwapTPforTPParams memory params = operationsSwapTPforTP[operId_];
        delete operationsSwapTPforTP[operId_];
        uint256 combinedCglb = mocMultiCollateralGuard.calcCombinedCglb(normFactors_);
        uint256 combinedCtargemaCA = mocMultiCollateralGuard.calcCombinedCtargemaCA(normFactors_);
        bool ctargemaTPRelation = bucket_.calcCtargemaTP(params.tpTo) > bucket_.calcCtargemaTP(params.tpFrom);
        if (ctargemaTPRelation && !mocMultiCollateralGuard.evalCoverage(normFactors_))
            revert LowCoverage(combinedCglb, combinedCtargemaCA);
        (, uint256 qTPMinted, , MocCore.FeeCalcs memory _feeCalcs) = bucket_.execSwapTPforTP(
            params,
            mocMultiCollateralGuard.getRealTPAvailableToMint(bucket_, params.tpTo)
        );
        _onDeferredTPforTPSwapped(operId_, params, qTPMinted, _feeCalcs);
        return true;
    }

    function getCustomMockValue() external view override returns (uint256) {
        return newVariable + execFee[OperType.mintTC];
    }
}
