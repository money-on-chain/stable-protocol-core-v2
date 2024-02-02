// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.20;

import { MocQueue, MocCore, MocOperations } from "../queue/MocQueue.sol";
import { UpgradableMock } from "./upgradeability/MocUpgradeMocks.sol";

/**
 * @title MocQueueMock: Allows Deferral execution without error handling
 * @dev Intended to allow Deferral testing using behaviors, including error tests
 */
contract MocQueueMock is MocQueue, UpgradableMock {
    function _executeMintTC(uint256 operId_, uint256 combinedCglb_) internal override returns (bool executed) {
        MocCore.MintTCParams memory params = operationsMintTC[operId_];
        delete operationsMintTC[operId_];
        (uint256 _qACtotalNeeded, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations.execMintTC(
            params,
            combinedCglb_
        );
        _onDeferredTCMinted(operId_, params, _qACtotalNeeded, _feeCalcs);
        return true;
    }

    function _executeRedeemTC(
        uint256 operId_,
        uint256 combinedCglb_,
        uint256 realTCAvailableToRedeem_
    ) internal override returns (bool executed) {
        MocCore.RedeemTCParams memory params = operationsRedeemTC[operId_];
        delete operationsRedeemTC[operId_];
        (uint256 _qACRedeemed, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations.execRedeemTC(
            params,
            combinedCglb_,
            realTCAvailableToRedeem_
        );
        _onDeferredTCRedeemed(operId_, params, _qACRedeemed, _feeCalcs);
        return true;
    }

    function _executeMintTP(
        uint256 operId_,
        MocOperations bucket_,
        uint256 combinedCglb_
    ) internal override returns (bool executed) {
        MocCore.MintTPParams memory params = operationsMintTP[operId_];
        delete operationsMintTP[operId_];
        (uint256 _qACtotalNeeded, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations.execMintTP(
            params,
            combinedCglb_,
            mocMultiCollateralGuard.getRealTPAvailableToMint(bucket_, params.tp)
        );
        _onDeferredTPMinted(operId_, params, _qACtotalNeeded, _feeCalcs);
        return true;
    }

    function _executeRedeemTP(uint256 operId_, uint256 combinedCglb_) internal override returns (bool executed) {
        MocCore.RedeemTPParams memory params = operationsRedeemTP[operId_];
        delete operationsRedeemTP[operId_];
        (uint256 _qACRedeemed, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations.execRedeemTP(params, combinedCglb_);
        _onDeferredTPRedeemed(operId_, params, _qACRedeemed, _feeCalcs);
        return true;
    }

    function _executeMintTCandTP(uint256 operId_, uint256 combinedCglb_) internal override returns (bool executed) {
        MocCore.MintTCandTPParams memory params = operationsMintTCandTP[operId_];
        delete operationsMintTCandTP[operId_];
        (uint256 _qACtotalNeeded, uint256 _qTPMinted, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations
            .execMintTCandTP(params, combinedCglb_);
        _onDeferredTCandTPMinted(operId_, params, _qTPMinted, _qACtotalNeeded, _feeCalcs);
        return true;
    }

    function _executeRedeemTCandTP(
        uint256 operId_,
        uint256 combinedCglb_,
        uint256 realCtargemaCA_
    ) internal override returns (bool executed) {
        MocCore.RedeemTCandTPParams memory params = operationsRedeemTCandTP[operId_];
        delete operationsRedeemTCandTP[operId_];
        (uint256 _qACRedeemed, uint256 _qTPRedeemed, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations
            .execRedeemTCandTP(params, combinedCglb_, realCtargemaCA_);
        _onDeferredTCandTPRedeemed(operId_, params, _qTPRedeemed, _qACRedeemed, _feeCalcs);
        return true;
    }

    function _executeSwapTCforTP(
        uint256 operId_,
        MocOperations bucket_,
        uint256 combinedCglb_,
        uint256 realTCAvailableToRedeem_
    ) internal override returns (bool executed) {
        MocCore.SwapTCforTPParams memory params = operationsSwapTCforTP[operId_];
        delete operationsSwapTCforTP[operId_];
        (, uint256 qTPMinted, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations.execSwapTCforTP(
            params,
            combinedCglb_,
            realTCAvailableToRedeem_,
            mocMultiCollateralGuard.getRealTPAvailableToMint(bucket_, params.tp)
        );
        _onDeferredTCforTPSwapped(operId_, params, qTPMinted, _feeCalcs);
        return true;
    }

    function _executeSwapTPforTC(uint256 operId_, uint256 combinedCglb_) internal override returns (bool executed) {
        MocCore.SwapTPforTCParams memory params = operationsSwapTPforTC[operId_];
        delete operationsSwapTPforTC[operId_];
        (, uint256 qTCMinted, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations.execSwapTPforTC(
            params,
            combinedCglb_
        );
        _onDeferredTPforTCSwapped(operId_, params, qTCMinted, _feeCalcs);
        return true;
    }

    function _executeSwapTPforTP(
        uint256 operId_,
        MocOperations bucket_,
        uint256 combinedCglb_
    ) internal override returns (bool executed) {
        MocCore.SwapTPforTPParams memory params = operationsSwapTPforTP[operId_];
        delete operationsSwapTPforTP[operId_];
        (, uint256 qTPMinted, , MocCore.FeeCalcs memory _feeCalcs) = mocOperations.execSwapTPforTP(
            params,
            combinedCglb_,
            mocMultiCollateralGuard.getRealTPAvailableToMint(bucket_, params.tpTo)
        );
        _onDeferredTPforTPSwapped(operId_, params, qTPMinted, _feeCalcs);
        return true;
    }

    function getCustomMockValue() external view override returns (uint256) {
        return newVariable + execFee[OperType.mintTC];
    }
}
