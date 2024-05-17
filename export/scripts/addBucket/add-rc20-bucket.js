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
var hardhat_1 = require("hardhat");
var utils_1 = require("../utils");
var add_bucket_config_1 = require("./add-bucket.config");
// global scope, and execute the script.
var hre = require("hardhat");
function main() {
    return __awaiter(this, void 0, void 0, function () {
        var deployments, getNamedAccounts, deployer, signer, defaultDeployParams, addBucketParams, bucketId, ctVariant, queueVariant, mocCoreVariant, mocMultiCollateralGuardAddress, deployedMocMultiCollateralGuard, deployedTCContract, deployedMocQueue, mocCARC20, bucket0Deployment, bucket0, baseBucketTPAmount, mocCore, tpParams, gasLimit, i, tpAddress, addBucketChangerDeploy, addBucketChanger;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    console.log("Script: Add Bucket started");
                    deployments = hre.deployments, getNamedAccounts = hre.getNamedAccounts;
                    return [4 /*yield*/, getNamedAccounts()];
                case 1:
                    deployer = (_a.sent()).deployer;
                    signer = hardhat_1.ethers.provider.getSigner();
                    defaultDeployParams = (0, utils_1.getNetworkDeployParams)(hre);
                    addBucketParams = __assign(__assign({}, defaultDeployParams), add_bucket_config_1.addBucketConfig);
                    bucketId = addBucketParams.bucketId;
                    ctVariant = "CTCARC20" + bucketId;
                    queueVariant = "MocQueueCARC20" + bucketId;
                    mocCoreVariant = "MocCARC20" + bucketId;
                    if (!!addBucketParams.mocMultiCollateralGuard) return [3 /*break*/, 3];
                    return [4 /*yield*/, deployments.getOrNull("MocMultiCollateralGuardCARC20Proxy")];
                case 2:
                    deployedMocMultiCollateralGuard = _a.sent();
                    if (!deployedMocMultiCollateralGuard)
                        throw new Error("No deployedMocMultiCollateralGuard deployed.");
                    console.log("No mocMultiCollateralGuard provided, using deployment one:", deployedMocMultiCollateralGuard.address);
                    mocMultiCollateralGuardAddress = deployedMocMultiCollateralGuard.address;
                    return [3 /*break*/, 4];
                case 3:
                    mocMultiCollateralGuardAddress = addBucketParams.mocMultiCollateralGuard;
                    _a.label = 4;
                case 4: return [4 /*yield*/, (0, utils_1.deployCollateralToken)(ctVariant)(hre)];
                case 5:
                    _a.sent();
                    return [4 /*yield*/, (0, utils_1.deployQueue)(hre, queueVariant, mocMultiCollateralGuardAddress)];
                case 6:
                    _a.sent();
                    return [4 /*yield*/, deployments.getOrNull(ctVariant + "Proxy")];
                case 7:
                    deployedTCContract = _a.sent();
                    if (!deployedTCContract)
                        throw new Error("No ".concat(ctVariant, " deployed."));
                    return [4 /*yield*/, deployments.getOrNull(queueVariant + "Proxy")];
                case 8:
                    deployedMocQueue = _a.sent();
                    if (!deployedMocQueue)
                        throw new Error("No ".concat(queueVariant, " deployed."));
                    return [4 /*yield*/, (0, utils_1.deployCARC20With)(hre, mocCoreVariant, {}, addBucketParams, deployedTCContract.address, deployedMocQueue.address)];
                case 9:
                    mocCARC20 = _a.sent();
                    return [4 /*yield*/, deployments.getOrNull("MocCARC20Proxy")];
                case 10:
                    bucket0Deployment = _a.sent();
                    if (!bucket0Deployment)
                        throw new Error("No MocCARC20Proxy deployed.");
                    return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocCARC20", bucket0Deployment.address, signer)];
                case 11:
                    bucket0 = _a.sent();
                    return [4 /*yield*/, bucket0.getTpAmount()];
                case 12:
                    baseBucketTPAmount = _a.sent();
                    return [4 /*yield*/, hardhat_1.ethers.getContractAt("MocCARC20", mocCARC20.address, signer)];
                case 13:
                    mocCore = _a.sent();
                    tpParams = add_bucket_config_1.addBucketConfig.tpParams, gasLimit = add_bucket_config_1.addBucketConfig.gasLimit;
                    i = 0;
                    _a.label = 14;
                case 14:
                    if (!(i < baseBucketTPAmount.toNumber())) return [3 /*break*/, 19];
                    return [4 /*yield*/, bucket0.tpTokens(i)];
                case 15:
                    tpAddress = _a.sent();
                    if (!tpParams || !tpParams.tpParams[i])
                        throw new Error("No params for the given TP ".concat(i, ", ").concat(tpAddress, "."));
                    return [4 /*yield*/, (0, utils_1.addMissingPriceProviders)({ hre: hre, tpParams: tpParams.tpParams, gasLimit: gasLimit })];
                case 16:
                    _a.sent();
                    console.log("Adding existent TP ".concat(tpAddress, " to the new bucket"));
                    return [4 /*yield*/, (0, utils_1.waitForTxConfirmation)(mocCore.addPeggedToken({
                            tpTokenAddress: tpAddress,
                            priceProviderAddress: tpParams.tpParams[i].priceProvider,
                            tpCtarg: tpParams.tpParams[i].ctarg,
                            tpMintFee: tpParams.tpParams[i].mintFee,
                            tpRedeemFee: tpParams.tpParams[i].redeemFee,
                            tpEma: tpParams.tpParams[i].initialEma,
                            tpEmaSf: tpParams.tpParams[i].smoothingFactor,
                        }, {
                            gasLimit: gasLimit,
                        }))];
                case 17:
                    _a.sent();
                    _a.label = 18;
                case 18:
                    i++;
                    return [3 /*break*/, 14];
                case 19:
                    console.log("Deploying AddBucket changer for mocMultiCollateralGuard: ".concat(mocMultiCollateralGuardAddress, " and bucket: ").concat(mocCARC20.address));
                    return [4 /*yield*/, deployments.deploy("AddBucketChangerTemplate", {
                            from: deployer,
                            args: [addBucketParams.mocMultiCollateralGuard, mocCARC20.address],
                            gasLimit: gasLimit,
                        })];
                case 20:
                    addBucketChangerDeploy = _a.sent();
                    return [4 /*yield*/, hardhat_1.ethers.getContractAt("AddBucketChangerTemplate", addBucketChangerDeploy.address, signer)];
                case 21:
                    addBucketChanger = _a.sent();
                    console.log("Executing AddBucket changer");
                    return [4 /*yield*/, addBucketChanger.execute()];
                case 22:
                    _a.sent();
                    console.log("Script: Add Bucket completed");
                    return [2 /*return*/];
            }
        });
    });
}
// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
main().catch(function (error) {
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=add-rc20-bucket.js.map