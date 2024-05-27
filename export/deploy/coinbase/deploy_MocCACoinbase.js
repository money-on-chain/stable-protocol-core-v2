"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
var hardhat_1 = require("hardhat");
var utils_1 = require("../../scripts/utils");
var deployFunc = function (hre) { return __awaiter(void 0, void 0, void 0, function () {
    var deployments, getNamedAccounts, pauser, _a, coreParams, settlementParams, feeParams, tpParams, mocAddresses, gasLimit, signer, deployedMocExpansionContract, deployedTCContract, CollateralToken, deployedMocVendors, deployedMocQueue, deployedMocMultiCollateralGuard, pauserAddress, feeTokenAddress, feeTokenPriceProviderAddress, mocFeeFlowAddress, mocAppreciationBeneficiaryAddress, tcInterestCollectorAddress, maxAbsoluteOpProviderAddress, maxOpDiffProviderAddress, coinbaseFailedTransferFallback, _b, governorAddress, interimGovernor, rc20MockFactory, priceProviderMockFactory, DataProviderMockFactory, mocCACoinbase, mocCore, mocQueue, mocMultiCollateralGuard;
    return __generator(this, function (_c) {
        switch (_c.label) {
            case 0:
                deployments = hre.deployments, getNamedAccounts = hre.getNamedAccounts;
                return [4 /*yield*/, getNamedAccounts()];
            case 1:
                pauser = (_c.sent()).pauser;
                _a = (0, utils_1.getNetworkDeployParams)(hre), coreParams = _a.coreParams, settlementParams = _a.settlementParams, feeParams = _a.feeParams, tpParams = _a.tpParams, mocAddresses = _a.mocAddresses, gasLimit = _a.gasLimit;
                signer = hardhat_1.ethers.provider.getSigner();
                return [4 /*yield*/, deployments.getOrNull("MocCACoinbaseExpansion")];
            case 2:
                deployedMocExpansionContract = _c.sent();
                if (!deployedMocExpansionContract)
                    throw new Error("No MocCACoinbaseExpansion deployed.");
                return [4 /*yield*/, deployments.getOrNull("CollateralTokenCoinbaseProxy")];
            case 3:
                deployedTCContract = _c.sent();
                if (!deployedTCContract)
                    throw new Error("No CollateralTokenCoinbaseProxy deployed.");
                return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocTC", deployedTCContract.address, signer)];
            case 4:
                CollateralToken = _c.sent();
                return [4 /*yield*/, deployments.getOrNull("MocVendorsCACoinbaseProxy")];
            case 5:
                deployedMocVendors = _c.sent();
                if (!deployedMocVendors)
                    throw new Error("No MocVendors deployed.");
                return [4 /*yield*/, deployments.getOrNull("MocQueueCoinbaseProxy")];
            case 6:
                deployedMocQueue = _c.sent();
                if (!deployedMocQueue)
                    throw new Error("No MocQueue deployed.");
                return [4 /*yield*/, deployments.getOrNull("MocMultiCollateralGuardCoinbaseProxy")];
            case 7:
                deployedMocMultiCollateralGuard = _c.sent();
                if (!deployedMocMultiCollateralGuard)
                    throw new Error("No MocMultiCollateralGuard deployed.");
                pauserAddress = mocAddresses.pauserAddress, feeTokenAddress = mocAddresses.feeTokenAddress, feeTokenPriceProviderAddress = mocAddresses.feeTokenPriceProviderAddress, mocFeeFlowAddress = mocAddresses.mocFeeFlowAddress, mocAppreciationBeneficiaryAddress = mocAddresses.mocAppreciationBeneficiaryAddress, tcInterestCollectorAddress = mocAddresses.tcInterestCollectorAddress, maxAbsoluteOpProviderAddress = mocAddresses.maxAbsoluteOpProviderAddress, maxOpDiffProviderAddress = mocAddresses.maxOpDiffProviderAddress, coinbaseFailedTransferFallback = mocAddresses.coinbaseFailedTransferFallback;
                return [4 /*yield*/, (0, utils_1.getGovernorAddresses)(hre)];
            case 8:
                _b = _c.sent(), governorAddress = _b.governorAddress, interimGovernor = _b.interimGovernor;
                if (!hre.network.tags.testing) return [3 /*break*/, 16];
                return [4 /*yield*/, hardhat_1.ethers.getContractFactory("ERC20Mock")];
            case 9:
                rc20MockFactory = _c.sent();
                return [4 /*yield*/, rc20MockFactory.deploy()];
            case 10:
                feeTokenAddress = (_c.sent()).address;
                return [4 /*yield*/, hardhat_1.ethers.getContractFactory("PriceProviderMock")];
            case 11:
                priceProviderMockFactory = _c.sent();
                return [4 /*yield*/, priceProviderMockFactory.deploy(hardhat_1.ethers.utils.parseEther("1"))];
            case 12:
                feeTokenPriceProviderAddress = (_c.sent()).address;
                return [4 /*yield*/, hardhat_1.ethers.getContractFactory("DataProviderMock")];
            case 13:
                DataProviderMockFactory = _c.sent();
                return [4 /*yield*/, DataProviderMockFactory.deploy(utils_1.CONSTANTS.MAX_UINT256)];
            case 14:
                maxAbsoluteOpProviderAddress = (_c.sent()).address;
                return [4 /*yield*/, DataProviderMockFactory.deploy(utils_1.CONSTANTS.MAX_UINT256)];
            case 15:
                maxOpDiffProviderAddress = (_c.sent()).address;
                // While testing, we use pauser account
                pauserAddress = pauser;
                _c.label = 16;
            case 16: return [4 /*yield*/, (0, utils_1.deployUUPSArtifact)({
                    hre: hre,
                    contract: "MocCACoinbase",
                    initializeArgs: [
                        {
                            initializeCoreParams: {
                                initializeBaseBucketParams: {
                                    mocQueueAddress: deployedMocQueue.address,
                                    feeTokenAddress: feeTokenAddress,
                                    feeTokenPriceProviderAddress: feeTokenPriceProviderAddress,
                                    tcTokenAddress: CollateralToken.address,
                                    mocFeeFlowAddress: mocFeeFlowAddress,
                                    mocAppreciationBeneficiaryAddress: mocAppreciationBeneficiaryAddress,
                                    protThrld: coreParams.protThrld,
                                    liqThrld: coreParams.liqThrld,
                                    feeRetainer: feeParams.feeRetainer,
                                    tcMintFee: feeParams.mintFee,
                                    tcRedeemFee: feeParams.redeemFee,
                                    swapTPforTPFee: feeParams.swapTPforTPFee,
                                    swapTPforTCFee: feeParams.swapTPforTCFee,
                                    swapTCforTPFee: feeParams.swapTCforTPFee,
                                    redeemTCandTPFee: feeParams.redeemTCandTPFee,
                                    mintTCandTPFee: feeParams.mintTCandTPFee,
                                    feeTokenPct: feeParams.feeTokenPct,
                                    successFee: coreParams.successFee,
                                    appreciationFactor: coreParams.appreciationFactor,
                                    bes: settlementParams.bes,
                                    tcInterestCollectorAddress: tcInterestCollectorAddress,
                                    tcInterestRate: coreParams.tcInterestRate,
                                    tcInterestPaymentBlockSpan: coreParams.tcInterestPaymentBlockSpan,
                                    maxAbsoluteOpProviderAddress: maxAbsoluteOpProviderAddress,
                                    maxOpDiffProviderAddress: maxOpDiffProviderAddress,
                                    decayBlockSpan: coreParams.decayBlockSpan,
                                    allowDifferentRecipient: coreParams.allowDifferentRecipient,
                                },
                                governorAddress: tpParams ? interimGovernor : governorAddress,
                                pauserAddress: pauserAddress,
                                mocCoreExpansion: deployedMocExpansionContract.address,
                                emaCalculationBlockSpan: coreParams.emaCalculationBlockSpan,
                                mocVendors: deployedMocVendors.address,
                            },
                            transferMaxGas: coreParams.transferMaxGas,
                            coinbaseFailedTransferFallback: coinbaseFailedTransferFallback,
                        },
                    ],
                })];
            case 17:
                mocCACoinbase = _c.sent();
                console.log("Delegating CT roles to Moc");
                // Assign TC Roles, and renounce deployer ADMIN
                return [4 /*yield*/, (0, utils_1.waitForTxConfirmation)(CollateralToken.transferAllRoles(mocCACoinbase.address))];
            case 18:
                // Assign TC Roles, and renounce deployer ADMIN
                _c.sent();
                console.log("initialization completed!");
                return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocCACoinbase", mocCACoinbase.address, signer)];
            case 19:
                mocCore = _c.sent();
                if (!tpParams) return [3 /*break*/, 23];
                return [4 /*yield*/, (0, utils_1.addMissingPriceProviders)({ hre: hre, tpParams: tpParams.tpParams, gasLimit: gasLimit })];
            case 20:
                _c.sent();
                return [4 /*yield*/, (0, utils_1.addPeggedTokens)(hre, governorAddress, mocCore, tpParams)];
            case 21:
                _c.sent();
                console.log("[ATTENTION] Changing governor for MocCore. Governor address: ".concat(governorAddress));
                return [4 /*yield*/, (0, utils_1.waitForTxConfirmation)(mocCore.changeGovernor(governorAddress))];
            case 22:
                _c.sent();
                _c.label = 23;
            case 23: return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocQueue", deployedMocQueue.address, signer)];
            case 24:
                mocQueue = _c.sent();
                console.log("Registering mocCoinbase bucket as enqueuer: ".concat(mocCACoinbase.address));
                return [4 /*yield*/, mocQueue.registerBucket(mocCACoinbase.address)];
            case 25:
                _c.sent();
                return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocMultiCollateralGuard", deployedMocMultiCollateralGuard.address, signer)];
            case 26:
                mocMultiCollateralGuard = _c.sent();
                return [4 /*yield*/, mocMultiCollateralGuard.addBucket(mocCACoinbase.address)];
            case 27:
                _c.sent();
                console.log("[ATTENTION] Changing governor for MocQueue and MocMultiCollateralGuard. Governor address: ".concat(governorAddress));
                return [4 /*yield*/, (0, utils_1.waitForTxConfirmation)(mocQueue.changeGovernor(governorAddress))];
            case 28:
                _c.sent();
                return [4 /*yield*/, (0, utils_1.waitForTxConfirmation)(mocMultiCollateralGuard.changeGovernor(governorAddress))];
            case 29:
                _c.sent();
                return [2 /*return*/, hre.network.live]; // prevents re execution on live networks
        }
    });
}); };
exports.default = deployFunc;
deployFunc.id = "deployed_MocCACoinbase"; // id required to prevent re-execution
deployFunc.tags = ["MocCACoinbase"];
deployFunc.dependencies = [
    "CollateralTokenCoinbase",
    "MocVendorsCACoinbase",
    "MocCACoinbaseExpansion",
    "MocQueueCoinbase",
];
//# sourceMappingURL=deploy_MocCACoinbase.js.map