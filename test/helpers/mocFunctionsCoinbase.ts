// @ts-nocheck
import hre, { ethers } from "hardhat";
import { getNetworkDeployParams, noVendor } from "../../scripts/utils";
import { MoCFunctions, ethersGetBalance, pEth } from "./utils";
import { mocFunctionsCommons } from "./mocFunctionsCommons";
import { assertPrec } from "./assertHelper";

const gasPrice = 0;

const mintTC =
  (mocImpl, tcMintExecCost) =>
  async ({ from, to, qTC, qACmax = qTC * 10, vendor = noVendor, applyPrecision = true, execFee = tcMintExecCost }) => {
    const signer = await ethers.getSigner(from);
    if (applyPrecision) {
      qTC = pEth(qTC);
      qACmax = pEth(qACmax) + execFee;
    } else qACmax += execFee;
    return mocImpl.connect(signer).mintTC(qTC, to || from, vendor, { value: qACmax, gasPrice });
  };

const mintTP =
  (mocImpl, mocPeggedTokens, tpMintExecCost) =>
  async ({
    i = 0,
    tp,
    from,
    to,
    qTP,
    qACmax = qTP * 10,
    vendor = noVendor,
    applyPrecision = true,
    execFee = tpMintExecCost,
  }) => {
    const signer = await ethers.getSigner(from);
    if (applyPrecision) {
      qTP = pEth(qTP);
      qACmax = pEth(qACmax) + execFee;
    } else qACmax += execFee;
    tp = tp || mocPeggedTokens[i].target.toString();
    return mocImpl.connect(signer).mintTP(tp, qTP, to || from, vendor, { value: qACmax, gasPrice });
  };

const mintTCandTP =
  (mocImpl, mocPeggedTokens, mintTCandTPExecCost) =>
  async ({
    i = 0,
    tp,
    from,
    to,
    qTP,
    qACmax = qTP * 10,
    vendor = noVendor,
    applyPrecision = true,
    execFee = mintTCandTPExecCost,
  }) => {
    const signer = await ethers.getSigner(from);
    if (applyPrecision) {
      qTP = pEth(qTP);
      qACmax = pEth(qACmax) + execFee;
    } else qACmax += execFee;
    tp = tp || mocPeggedTokens[i].target.toString();
    return mocImpl.connect(signer).mintTCandTP(tp, qTP, to || from, vendor, { value: qACmax, gasPrice });
  };

const swapTPforTP =
  (mocImpl, mocPeggedTokens, swapTPforTPExecCost) =>
  async ({
    iFrom = 0,
    iTo = 1,
    tpFrom,
    tpTo,
    from,
    to,
    qTP,
    qTPmin = 0,
    qACmax = qTP * 10,
    vendor = noVendor,
    applyPrecision = true,
    execFee = swapTPforTPExecCost,
  }) => {
    const signer = await ethers.getSigner(from);
    if (applyPrecision) {
      qTP = pEth(qTP);
      qTPmin = pEth(qTPmin);
      qACmax = pEth(qACmax) + execFee;
    } else qACmax += execFee;
    tpFrom = tpFrom || mocPeggedTokens[iFrom];
    tpTo = tpTo || mocPeggedTokens[iTo];
    await tpFrom.connect(signer).increaseAllowance(mocImpl.target.toString(), qTP);
    return mocImpl
      .connect(signer)
      .swapTPforTP(tpFrom.target.toString(), tpTo.target.toString(), qTP, qTPmin, to || from, vendor, {
        value: qACmax,
        gasPrice,
      });
  };

const swapTPforTC =
  (mocImpl, mocPeggedTokens, swapTPforTCExecCost) =>
  async ({
    i = 0,
    tp,
    from,
    to,
    qTP,
    qTCmin = 0,
    qACmax = qTP * 10,
    vendor = noVendor,
    applyPrecision = true,
    execFee = swapTPforTCExecCost,
  }) => {
    const signer = await ethers.getSigner(from);
    if (applyPrecision) {
      qTP = pEth(qTP);
      qTCmin = pEth(qTCmin);
      qACmax = pEth(qACmax) + execFee;
    } else qACmax += execFee;
    tp = tp || mocPeggedTokens[i];
    await tp.connect(signer).increaseAllowance(mocImpl.target.toString(), qTP);
    return mocImpl
      .connect(signer)
      .swapTPforTC(tp.target.toString(), qTP, qTCmin, to || from, vendor, { value: qACmax, gasPrice });
  };

const swapTCforTP =
  (mocImpl, mocCollateralToken, mocPeggedTokens, swapTCforTPExecCost) =>
  async ({
    i = 0,
    tp,
    from,
    to,
    qTC,
    qTPmin = 0,
    qACmax = qTC * 10,
    vendor = noVendor,
    applyPrecision = true,
    execFee = swapTCforTPExecCost,
  }) => {
    const signer = await ethers.getSigner(from);
    if (applyPrecision) {
      qTC = pEth(qTC);
      qTPmin = pEth(qTPmin);
      qACmax = pEth(qACmax) + execFee;
    } else qACmax += execFee;
    tp = tp || mocPeggedTokens[i].target.toString();
    await mocCollateralToken.connect(signer).increaseAllowance(mocImpl.target.toString(), qTC);
    return mocImpl.connect(signer).swapTCforTP(tp, qTC, qTPmin, to || from, vendor, { value: qACmax, gasPrice });
  };

const assertACResult =
  () =>
  execFee =>
  (...args) => {
    if (!BigInt.isBigInt(args[0])) {
      args[0] = pEth(args[0]);
    }
    return assertPrec(args[0] + execFee, ...args.slice(1));
  };

export const mocFunctionsCoinbase = async ({
  mocImpl,
  mocMultiCollateralGuard,
  mocCollateralToken,
  mocPeggedTokens,
  priceProviders,
}): Promise<MoCFunctions> => {
  const { execCostParams: execFee } = getNetworkDeployParams(hre).queueParams;
  const commonFncs = await mocFunctionsCommons({
    mocImpl,
    mocMultiCollateralGuard,
    mocCollateralToken,
    mocPeggedTokens,
    priceProviders,
    execFee,
  });
  const execWrap = commonFncs.execWrap;
  return {
    mintTC: execWrap(execFee.tcMintExecCost, mintTC(mocImpl, execFee.tcMintExecCost)),
    mintTP: execWrap(execFee.tpMintExecCost, mintTP(mocImpl, mocPeggedTokens, execFee.tpMintExecCost)),
    mintTCandTP: execWrap(
      execFee.mintTCandTPExecCost,
      mintTCandTP(mocImpl, mocPeggedTokens, execFee.mintTCandTPExecCost),
    ),
    swapTPforTP: execWrap(
      execFee.swapTPforTPExecCost,
      swapTPforTP(mocImpl, mocPeggedTokens, execFee.swapTPforTPExecCost),
    ),
    swapTPforTC: execWrap(
      execFee.swapTPforTCExecCost,
      swapTPforTC(mocImpl, mocPeggedTokens, execFee.swapTPforTCExecCost),
    ),
    swapTCforTP: execWrap(
      execFee.swapTCforTPExecCost,
      swapTCforTP(mocImpl, mocCollateralToken, mocPeggedTokens, execFee.swapTCforTPExecCost),
    ),
    assetBalanceOf: ethersGetBalance,
    acBalanceOf: ethersGetBalance,
    acTransfer: commonFncs.coinbaseTransfer,
    assertACResult: assertACResult(),
    refreshACBalance: () => {},
    ...commonFncs,
  };
};
