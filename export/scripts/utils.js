"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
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
exports.deployCARC20With = exports.deployCARC20 = exports.addPeggedTokens = exports.addMissingPriceProviders = exports.getNetworkDeployParams = exports.deployVendors = exports.getGovernorAddresses = exports.deployMultiCollateralGuard = exports.deployQueue = exports.deployCollateralToken = exports.deployUUPSArtifact = exports.waitForTxConfirmation = exports.noVendor = exports.ENQUEUER_ROLE = exports.PAUSER_ROLE = exports.BURNER_ROLE = exports.MINTER_ROLE = exports.DEFAULT_ADMIN_ROLE = exports.CONSTANTS = void 0;
var hardhat_1 = require("hardhat");
var bignumber_1 = require("@ethersproject/bignumber");
exports.CONSTANTS = {
    ZERO_ADDRESS: hardhat_1.ethers.constants.AddressZero,
    MAX_UINT256: hardhat_1.ethers.constants.MaxUint256,
    MAX_BALANCE: hardhat_1.ethers.constants.MaxUint256.div((1e17).toString()),
    PRECISION: bignumber_1.BigNumber.from((1e18).toString()),
    ONE: bignumber_1.BigNumber.from((1e18).toString()),
};
exports.DEFAULT_ADMIN_ROLE = "0x0000000000000000000000000000000000000000000000000000000000000000";
exports.MINTER_ROLE = hardhat_1.ethers.utils.keccak256(hardhat_1.ethers.utils.toUtf8Bytes("MINTER_ROLE"));
exports.BURNER_ROLE = hardhat_1.ethers.utils.keccak256(hardhat_1.ethers.utils.toUtf8Bytes("BURNER_ROLE"));
exports.PAUSER_ROLE = hardhat_1.ethers.utils.keccak256(hardhat_1.ethers.utils.toUtf8Bytes("PAUSER_ROLE"));
exports.ENQUEUER_ROLE = hardhat_1.ethers.utils.keccak256(hardhat_1.ethers.utils.toUtf8Bytes("ENQUEUER_ROLE"));
exports.noVendor = exports.CONSTANTS.ZERO_ADDRESS;
var waitForTxConfirmation = function (tx, confirmations) {
    if (confirmations === void 0) { confirmations = 1; }
    return __awaiter(void 0, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, tx];
                case 1: return [2 /*return*/, (_a.sent()).wait(confirmations)];
            }
        });
    });
};
exports.waitForTxConfirmation = waitForTxConfirmation;
var deployUUPSArtifact = function (_a) {
    var hre = _a.hre, artifactBaseName = _a.artifactBaseName, contract = _a.contract, initializeArgs = _a.initializeArgs;
    return __awaiter(void 0, void 0, void 0, function () {
        var deploy, getNamedAccounts, deployer, gasLimit, execute, deployResult;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    deploy = hre.deployments.deploy, getNamedAccounts = hre.getNamedAccounts;
                    return [4 /*yield*/, getNamedAccounts()];
                case 1:
                    deployer = (_b.sent()).deployer;
                    gasLimit = (0, exports.getNetworkDeployParams)(hre).gasLimit;
                    artifactBaseName = artifactBaseName || contract;
                    if (initializeArgs) {
                        execute = {
                            init: {
                                methodName: "initialize",
                                args: initializeArgs,
                            },
                        };
                    }
                    return [4 /*yield*/, deploy("".concat(artifactBaseName, "Proxy"), {
                            contract: contract,
                            from: deployer,
                            proxy: {
                                proxyContract: "ERC1967Proxy",
                                proxyArgs: ["{implementation}", "{data}"],
                                execute: execute,
                            },
                            gasLimit: gasLimit,
                        })];
                case 2:
                    deployResult = _b.sent();
                    console.log("".concat(contract, ", as ").concat(artifactBaseName, " implementation deployed at ").concat(deployResult.implementation));
                    console.log("".concat(artifactBaseName, "Proxy ERC1967Proxy deployed at ").concat(deployResult.address));
                    return [2 /*return*/, deployResult];
            }
        });
    });
};
exports.deployUUPSArtifact = deployUUPSArtifact;
var deployCollateralToken = function (artifactBaseName) { return function (hre) { return __awaiter(void 0, void 0, void 0, function () {
    var ctParams, governorAddress, deployer;
    return __generator(this, function (_a) {
        switch (_a.label) {
            case 0:
                ctParams = (0, exports.getNetworkDeployParams)(hre).ctParams;
                return [4 /*yield*/, (0, exports.getGovernorAddresses)(hre)];
            case 1:
                governorAddress = (_a.sent()).governorAddress;
                return [4 /*yield*/, hre.getNamedAccounts()];
            case 2:
                deployer = (_a.sent()).deployer;
                return [4 /*yield*/, (0, exports.deployUUPSArtifact)({
                        hre: hre,
                        artifactBaseName: artifactBaseName,
                        contract: "MocTC",
                        initializeArgs: [
                            ctParams.name,
                            ctParams.symbol,
                            deployer,
                            governorAddress,
                        ],
                    })];
            case 3:
                _a.sent();
                return [2 /*return*/, hre.network.live]; // prevents re execution on live networks
        }
    });
}); }; };
exports.deployCollateralToken = deployCollateralToken;
var deployQueue = function (hre, artifactBaseName, mocMultiCollateralGuard) { return __awaiter(void 0, void 0, void 0, function () {
    var _a, queueParams, mocAddresses, interimGovernor;
    return __generator(this, function (_b) {
        switch (_b.label) {
            case 0:
                _a = (0, exports.getNetworkDeployParams)(hre), queueParams = _a.queueParams, mocAddresses = _a.mocAddresses;
                return [4 /*yield*/, (0, exports.getGovernorAddresses)(hre)];
            case 1:
                interimGovernor = (_b.sent()).interimGovernor;
                console.log("[WARNING] Using InterimGovernor for MocQueue:", interimGovernor);
                return [2 /*return*/, (0, exports.deployUUPSArtifact)({
                        hre: hre,
                        artifactBaseName: artifactBaseName,
                        contract: "MocQueue",
                        initializeArgs: [
                            interimGovernor,
                            mocAddresses.pauserAddress,
                            mocMultiCollateralGuard,
                            queueParams.minOperWaitingBlk,
                            queueParams.execFeeParams,
                        ],
                    })];
        }
    });
}); };
exports.deployQueue = deployQueue;
var deployMultiCollateralGuard = function (artifactBaseName) { return function (hre) { return __awaiter(void 0, void 0, void 0, function () {
    var _a, queueParams, mocAddresses, interimGovernor;
    return __generator(this, function (_b) {
        switch (_b.label) {
            case 0:
                _a = (0, exports.getNetworkDeployParams)(hre), queueParams = _a.queueParams, mocAddresses = _a.mocAddresses;
                return [4 /*yield*/, (0, exports.getGovernorAddresses)(hre)];
            case 1:
                interimGovernor = (_b.sent()).interimGovernor;
                console.log("[WARNING] Using InterimGovernor for MocMultiCollateralGuard:", interimGovernor);
                return [4 /*yield*/, (0, exports.deployUUPSArtifact)({
                        hre: hre,
                        artifactBaseName: artifactBaseName,
                        contract: "MocMultiCollateralGuard",
                        initializeArgs: [interimGovernor, mocAddresses.pauserAddress, queueParams.maxOperPerBatch],
                    })];
            case 2:
                _b.sent();
                return [2 /*return*/, hre.network.live]; // prevents re execution on live networks
        }
    });
}); }; };
exports.deployMultiCollateralGuard = deployMultiCollateralGuard;
var getGovernorAddresses = function (hre) { return __awaiter(void 0, void 0, void 0, function () {
    var _a, governorAddress, gasLimit, deploy, getNamedAccounts, deployer, interimGovernor, governorMock;
    return __generator(this, function (_b) {
        switch (_b.label) {
            case 0:
                _a = (0, exports.getNetworkDeployParams)(hre), governorAddress = _a.mocAddresses.governorAddress, gasLimit = _a.gasLimit;
                deploy = hre.deployments.deploy, getNamedAccounts = hre.getNamedAccounts;
                return [4 /*yield*/, getNamedAccounts()];
            case 1:
                deployer = (_b.sent()).deployer;
                if (!governorAddress && !hre.network.tags.testing)
                    throw new Error("Governor address param is required for non testing environments.");
                return [4 /*yield*/, deploy("InterimGovernor", {
                        contract: "InterimGovernor",
                        from: deployer,
                        gasLimit: gasLimit,
                    })];
            case 2:
                interimGovernor = (_b.sent()).address;
                if (!!governorAddress) return [3 /*break*/, 4];
                return [4 /*yield*/, deploy("GovernorMock", {
                        contract: "GovernorMock",
                        from: deployer,
                        gasLimit: gasLimit,
                    })];
            case 3:
                governorMock = (_b.sent()).address;
                console.log("[ONLY TESTING] Using GovernorMock:", governorMock);
                governorAddress = governorMock;
                _b.label = 4;
            case 4: return [2 /*return*/, { governorAddress: governorAddress, interimGovernor: interimGovernor }];
        }
    });
}); };
exports.getGovernorAddresses = getGovernorAddresses;
var deployVendors = function (artifactBaseName) { return function (hre) { return __awaiter(void 0, void 0, void 0, function () {
    var _a, pauserAddress, vendorsGuardianAddress, governorAddress;
    return __generator(this, function (_b) {
        switch (_b.label) {
            case 0:
                _a = (0, exports.getNetworkDeployParams)(hre).mocAddresses, pauserAddress = _a.pauserAddress, vendorsGuardianAddress = _a.vendorsGuardianAddress;
                return [4 /*yield*/, (0, exports.getGovernorAddresses)(hre)];
            case 1:
                governorAddress = (_b.sent()).governorAddress;
                return [4 /*yield*/, (0, exports.deployUUPSArtifact)({
                        hre: hre,
                        artifactBaseName: artifactBaseName,
                        contract: "MocVendors",
                        initializeArgs: [vendorsGuardianAddress, governorAddress, pauserAddress],
                    })];
            case 2:
                _b.sent();
                return [2 /*return*/, hre.network.live]; // prevents re execution on live networks
        }
    });
}); }; };
exports.deployVendors = deployVendors;
var getNetworkDeployParams = function (hre) {
    return hre.config.networks[hre.network.name].deployParameters;
};
exports.getNetworkDeployParams = getNetworkDeployParams;
var addMissingPriceProviders = function (_a) {
    var hre = _a.hre, tpParams = _a.tpParams, gasLimit = _a.gasLimit;
    return __awaiter(void 0, void 0, void 0, function () {
        var deploy, getNamedAccounts, deployer, _i, tpParams_1, tpParam, tpPriceProvider;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    deploy = hre.deployments.deploy, getNamedAccounts = hre.getNamedAccounts;
                    return [4 /*yield*/, getNamedAccounts()];
                case 1:
                    deployer = (_b.sent()).deployer;
                    _i = 0, tpParams_1 = tpParams;
                    _b.label = 2;
                case 2:
                    if (!(_i < tpParams_1.length)) return [3 /*break*/, 5];
                    tpParam = tpParams_1[_i];
                    if (!!tpParam.priceProvider) return [3 /*break*/, 4];
                    return [4 /*yield*/, deploy("PriceProviderMock", {
                            from: deployer,
                            args: [hardhat_1.ethers.utils.parseEther("1")],
                            gasLimit: gasLimit,
                        })];
                case 3:
                    tpPriceProvider = _b.sent();
                    tpParam.priceProvider = tpPriceProvider.address;
                    console.log("Deploying Fake PriceProvider for ".concat(tpParam.name, " at ").concat(tpPriceProvider.address));
                    _b.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5: return [2 /*return*/];
            }
        });
    });
};
exports.addMissingPriceProviders = addMissingPriceProviders;
var addPeggedTokens = function (hre, governorAddress, mocCore, tpParams) { return __awaiter(void 0, void 0, void 0, function () {
    var gasLimit, deployments, i, tpArtifact, mocRC20TP, signer, mocRC20Proxy;
    return __generator(this, function (_a) {
        switch (_a.label) {
            case 0:
                gasLimit = (0, exports.getNetworkDeployParams)(hre).gasLimit;
                if (!tpParams) return [3 /*break*/, 9];
                deployments = hre.deployments;
                i = 0;
                _a.label = 1;
            case 1:
                if (!(i < tpParams.tpParams.length)) return [3 /*break*/, 9];
                tpArtifact = tpParams.tpParams[i].artifact || "MocRC20";
                return [4 /*yield*/, (0, exports.deployUUPSArtifact)({ hre: hre, artifactBaseName: tpParams.tpParams[i].name, contract: tpArtifact })];
            case 2:
                _a.sent();
                return [4 /*yield*/, deployments.getOrNull(tpParams.tpParams[i].name + "Proxy")];
            case 3:
                mocRC20TP = _a.sent();
                if (!mocRC20TP)
                    throw new Error("No ".concat(tpParams.tpParams[i].name, " deployed"));
                signer = hardhat_1.ethers.provider.getSigner();
                return [4 /*yield*/, hardhat_1.ethers.getContractAt(tpArtifact, mocRC20TP.address, signer)];
            case 4:
                mocRC20Proxy = (_a.sent());
                console.log("Initializing ".concat(tpParams.tpParams[i].name, " PeggedToken..."));
                return [4 /*yield*/, (0, exports.waitForTxConfirmation)(mocRC20Proxy.initialize(tpParams.tpParams[i].name, tpParams.tpParams[i].symbol, mocCore.address, governorAddress, {
                        gasLimit: gasLimit,
                    }))];
            case 5:
                _a.sent();
                return [4 /*yield*/, (0, exports.addMissingPriceProviders)({ hre: hre, tpParams: tpParams.tpParams, gasLimit: gasLimit })];
            case 6:
                _a.sent();
                console.log("Adding ".concat(tpParams.tpParams[i].name, " as PeggedToken ").concat(i, "..."));
                return [4 /*yield*/, (0, exports.waitForTxConfirmation)(mocCore.addPeggedToken({
                        tpTokenAddress: mocRC20Proxy.address.toLowerCase(),
                        priceProviderAddress: tpParams.tpParams[i].priceProvider,
                        tpCtarg: tpParams.tpParams[i].ctarg,
                        tpMintFee: tpParams.tpParams[i].mintFee,
                        tpRedeemFee: tpParams.tpParams[i].redeemFee,
                        tpEma: tpParams.tpParams[i].initialEma,
                        tpEmaSf: tpParams.tpParams[i].smoothingFactor,
                    }, {
                        gasLimit: gasLimit,
                    }))];
            case 7:
                _a.sent();
                _a.label = 8;
            case 8:
                i++;
                return [3 /*break*/, 1];
            case 9: return [2 /*return*/];
        }
    });
}); };
exports.addPeggedTokens = addPeggedTokens;
var deployCARC20 = function (hre, mocCARC20Variant, ctVariant, extraInitParams) {
    if (extraInitParams === void 0) { extraInitParams = {}; }
    return __awaiter(void 0, void 0, void 0, function () {
        var deployments, signer, defaultDeployParams, tpParams, gasLimit, governorAddress, deployedTCContract, collateralToken, deployedMocQueue, deployedMocMultiCollateralGuard, mocCARC20, mocCore, mocQueue, mocMultiCollateralGuard;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    deployments = hre.deployments;
                    signer = hardhat_1.ethers.provider.getSigner();
                    defaultDeployParams = (0, exports.getNetworkDeployParams)(hre);
                    tpParams = defaultDeployParams.tpParams, gasLimit = defaultDeployParams.gasLimit;
                    return [4 /*yield*/, (0, exports.getGovernorAddresses)(hre)];
                case 1:
                    governorAddress = (_a.sent()).governorAddress;
                    return [4 /*yield*/, deployments.getOrNull(ctVariant + "Proxy")];
                case 2:
                    deployedTCContract = _a.sent();
                    if (!deployedTCContract)
                        throw new Error("No ".concat(ctVariant, " deployed."));
                    return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocTC", deployedTCContract.address, signer)];
                case 3:
                    collateralToken = _a.sent();
                    return [4 /*yield*/, deployments.getOrNull("MocQueueCARC20Proxy")];
                case 4:
                    deployedMocQueue = _a.sent();
                    if (!deployedMocQueue)
                        throw new Error("No MocQueue deployed.");
                    return [4 /*yield*/, deployments.getOrNull("MocMultiCollateralGuardCARC20Proxy")];
                case 5:
                    deployedMocMultiCollateralGuard = _a.sent();
                    if (!deployedMocMultiCollateralGuard)
                        throw new Error("No MocMultiCollateralGuard deployed.");
                    return [4 /*yield*/, (0, exports.deployCARC20With)(hre, mocCARC20Variant, extraInitParams, defaultDeployParams, collateralToken.address, deployedMocQueue.address)];
                case 6:
                    mocCARC20 = _a.sent();
                    console.log("Delegating CT roles to Moc");
                    // Assign TC Roles, and renounce deployer ADMIN
                    return [4 /*yield*/, (0, exports.waitForTxConfirmation)(collateralToken.transferAllRoles(mocCARC20.address))];
                case 7:
                    // Assign TC Roles, and renounce deployer ADMIN
                    _a.sent();
                    console.log("initialization completed!");
                    return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocCARC20", mocCARC20.address, signer)];
                case 8:
                    mocCore = _a.sent();
                    if (!tpParams) return [3 /*break*/, 12];
                    return [4 /*yield*/, (0, exports.addMissingPriceProviders)({ hre: hre, tpParams: tpParams.tpParams, gasLimit: gasLimit })];
                case 9:
                    _a.sent();
                    return [4 /*yield*/, (0, exports.addPeggedTokens)(hre, governorAddress, mocCore, tpParams)];
                case 10:
                    _a.sent();
                    console.log("[ATTENTION] Changing governor for MocCore. Governor address: ".concat(governorAddress));
                    return [4 /*yield*/, (0, exports.waitForTxConfirmation)(mocCore.changeGovernor(governorAddress))];
                case 11:
                    _a.sent();
                    _a.label = 12;
                case 12: return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocQueue", deployedMocQueue.address, signer)];
                case 13:
                    mocQueue = _a.sent();
                    console.log("Registering MocRC20 bucket as enqueuer: ".concat(mocCARC20.address));
                    return [4 /*yield*/, (0, exports.waitForTxConfirmation)(mocQueue.registerBucket(mocCARC20.address))];
                case 14:
                    _a.sent();
                    return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocMultiCollateralGuard", deployedMocMultiCollateralGuard.address, signer)];
                case 15:
                    mocMultiCollateralGuard = _a.sent();
                    return [4 /*yield*/, (0, exports.waitForTxConfirmation)(mocMultiCollateralGuard.addBucket(mocCARC20.address))];
                case 16:
                    _a.sent();
                    console.log("[ATTENTION] Changing governor for MocQueue and MocMultiCollateralGuard. Governor address: ".concat(governorAddress));
                    return [4 /*yield*/, (0, exports.waitForTxConfirmation)(mocQueue.changeGovernor(governorAddress))];
                case 17:
                    _a.sent();
                    return [4 /*yield*/, (0, exports.waitForTxConfirmation)(mocMultiCollateralGuard.changeGovernor(governorAddress))];
                case 18:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
};
exports.deployCARC20 = deployCARC20;
var deployCARC20With = function (hre, mocCARC20Variant, extraInitParams, deployParameters, tcTokenAddress, mocQueueAddress) {
    if (extraInitParams === void 0) { extraInitParams = {}; }
    return __awaiter(void 0, void 0, void 0, function () {
        var deployments, getNamedAccounts, _a, deployer, pauser, coreParams, settlementParams, feeParams, mocAddresses, tpParams, gasLimit, deployedMocExpansionContract, deployedMocVendors, collateralAssetAddress, pauserAddress, feeTokenAddress, feeTokenPriceProviderAddress, mocFeeFlowAddress, mocAppreciationBeneficiaryAddress, tcInterestCollectorAddress, maxAbsoluteOpProviderAddress, maxOpDiffProviderAddress, deploy, _b, governorAddress, interimGovernor, initializeArgs, mocCARC20;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    deployments = hre.deployments, getNamedAccounts = hre.getNamedAccounts;
                    return [4 /*yield*/, getNamedAccounts()];
                case 1:
                    _a = _c.sent(), deployer = _a.deployer, pauser = _a.pauser;
                    coreParams = deployParameters.coreParams, settlementParams = deployParameters.settlementParams, feeParams = deployParameters.feeParams, mocAddresses = deployParameters.mocAddresses, tpParams = deployParameters.tpParams, gasLimit = deployParameters.gasLimit;
                    return [4 /*yield*/, deployments.getOrNull("MocCARC20Expansion")];
                case 2:
                    deployedMocExpansionContract = _c.sent();
                    if (!deployedMocExpansionContract)
                        throw new Error("No MocCARC20Expansion deployed.");
                    return [4 /*yield*/, deployments.getOrNull("MocVendorsCARC20Proxy")];
                case 3:
                    deployedMocVendors = _c.sent();
                    if (!deployedMocVendors)
                        throw new Error("No MocVendors deployed.");
                    collateralAssetAddress = mocAddresses.collateralAssetAddress, pauserAddress = mocAddresses.pauserAddress, feeTokenAddress = mocAddresses.feeTokenAddress, feeTokenPriceProviderAddress = mocAddresses.feeTokenPriceProviderAddress, mocFeeFlowAddress = mocAddresses.mocFeeFlowAddress, mocAppreciationBeneficiaryAddress = mocAddresses.mocAppreciationBeneficiaryAddress, tcInterestCollectorAddress = mocAddresses.tcInterestCollectorAddress, maxAbsoluteOpProviderAddress = mocAddresses.maxAbsoluteOpProviderAddress, maxOpDiffProviderAddress = mocAddresses.maxOpDiffProviderAddress;
                    if (!hre.network.tags.testing) return [3 /*break*/, 9];
                    deploy = function (artifact, contract, args) { return __awaiter(void 0, void 0, void 0, function () {
                        var deployedArtifact;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0: return [4 /*yield*/, deployments.deploy(artifact, {
                                        contract: contract,
                                        from: deployer,
                                        gasLimit: gasLimit,
                                        args: args,
                                    })];
                                case 1:
                                    deployedArtifact = _a.sent();
                                    console.log("[ONLY TESTING] ".concat(artifact, " deployed to: ").concat(deployedArtifact.address));
                                    return [2 /*return*/, deployedArtifact.address];
                            }
                        });
                    }); };
                    return [4 /*yield*/, deploy("CollateralAssetCARC20", "ERC20Mock")];
                case 4:
                    // use deployments.deploy to get contract in fixture using deployments.getOrNull
                    collateralAssetAddress = _c.sent();
                    return [4 /*yield*/, deploy("FeeTokenMock", "ERC20Mock")];
                case 5:
                    feeTokenAddress = _c.sent();
                    return [4 /*yield*/, deploy("FeeTokenPriceProviderMock", "PriceProviderMock", [
                            hardhat_1.ethers.utils.parseEther("1"),
                        ])];
                case 6:
                    feeTokenPriceProviderAddress = _c.sent();
                    return [4 /*yield*/, deploy("MaxAbsoluteOpProviderMock", "DataProviderMock", [
                            exports.CONSTANTS.MAX_UINT256,
                        ])];
                case 7:
                    maxAbsoluteOpProviderAddress = _c.sent();
                    return [4 /*yield*/, deploy("MaxOpDiffProviderMock", "DataProviderMock", [exports.CONSTANTS.MAX_UINT256])];
                case 8:
                    maxOpDiffProviderAddress = _c.sent();
                    console.log("[ONLY TESTING] Using Pauser: ".concat(pauser));
                    // While testing, we use deployer as pauser
                    pauserAddress = pauser;
                    _c.label = 9;
                case 9: return [4 /*yield*/, (0, exports.getGovernorAddresses)(hre)];
                case 10:
                    _b = _c.sent(), governorAddress = _b.governorAddress, interimGovernor = _b.interimGovernor;
                    initializeArgs = [
                        __assign({ initializeCoreParams: {
                                initializeBaseBucketParams: {
                                    mocQueueAddress: mocQueueAddress,
                                    feeTokenAddress: feeTokenAddress,
                                    feeTokenPriceProviderAddress: feeTokenPriceProviderAddress,
                                    tcTokenAddress: tcTokenAddress,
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
                            }, acTokenAddress: collateralAssetAddress }, extraInitParams),
                    ];
                    mocCARC20 = (0, exports.deployUUPSArtifact)({
                        hre: hre,
                        artifactBaseName: mocCARC20Variant,
                        contract: "MocCARC20",
                        initializeArgs: initializeArgs,
                    });
                    return [2 /*return*/, mocCARC20];
            }
        });
    });
};
exports.deployCARC20With = deployCARC20With;
//# sourceMappingURL=utils.js.map