import { deployments, getNamedAccounts } from "hardhat";
import memoizee from "memoizee";
import {
  ERC20Mock,
  ERC20Mock__factory,
  MocMultiCollateralGuard,
  MocMultiCollateralGuard__factory,
  MocQueue,
  MocQueue__factory,
  MocRC20,
  MocVendors,
  MocVendors__factory,
  PriceProviderMock,
  PriceProviderMock__factory,
  MocCARC20,
  MocCARC20__factory,
  MocCACoinbase,
  MocCACoinbase__factory,
  MocTC__factory,
} from "../../typechain";
import { deployAndAddPeggedTokensToMultiBuckets, deployBucket, pEth } from "../helpers/utils";

export const fixtureDeployedMulticollateral = memoizee(
  (
    amountBuckets: number,
    amountPegTokens: number,
    tpParams?: any,
  ): (() => Promise<{
    mocBucketContracts: {
      mocImpl: MocCARC20 | MocCACoinbase;
      mocQueue: MocQueue;
      mocCollateralToken: MocRC20;
      collateralAsset?: ERC20Mock;
    }[];
    mocMultiCollateralGuard: MocMultiCollateralGuard;
    mocPeggedTokens: MocRC20[];
    priceProviders: PriceProviderMock[];
    feeToken: ERC20Mock;
    feeTokenPriceProvider: PriceProviderMock;
  }>) => {
    return deployments.createFixture(async ({ ethers }) => {
      await deployments.fixture();
      const signer = ethers.provider.getSigner();
      const { deployer, alice, bob, charlie, vendor } = await getNamedAccounts();
      let mocBucketContracts: {
        mocImpl: MocCARC20 | MocCACoinbase;
        mocQueue: MocQueue;
        mocCollateralToken: MocRC20;
        collateralAsset?: ERC20Mock;
      }[] = [];

      const deployedMocCARCContract = await deployments.getOrNull("MocCARC20Proxy");
      if (!deployedMocCARCContract) throw new Error("No MocCARC20Proxy deployed.");
      const mocCARC20: MocCARC20 = MocCARC20__factory.connect(deployedMocCARCContract.address, signer);

      const deployedMocCACoinbaseContract = await deployments.getOrNull("MocCACoinbaseProxy");
      if (!deployedMocCACoinbaseContract) throw new Error("No MocCACoinbaseProxy deployed.");
      const mocCACoinbase: MocCACoinbase = MocCACoinbase__factory.connect(
        deployedMocCACoinbaseContract.address,
        signer,
      );

      const deployedMultiCollateralGuard = await deployments.getOrNull("MocMultiCollateralGuardCARC20Proxy");
      if (!deployedMultiCollateralGuard) throw new Error("No MocMultiCollateralGuardCARC20Proxy deployed.");
      const mocMultiCollateralGuard: MocMultiCollateralGuard = MocMultiCollateralGuard__factory.connect(
        deployedMultiCollateralGuard.address,
        signer,
      );

      // all buckets have the same addresses
      const deployedMocExpansionContract = await deployments.getOrNull("MocCARC20Expansion");
      if (!deployedMocExpansionContract) throw new Error("No MocCARC20Expansion deployed.");

      const governorAddress = await mocCARC20.governor();
      const mocVendors: MocVendors = MocVendors__factory.connect(await mocCARC20.mocVendors(), signer);
      const feeToken = ERC20Mock__factory.connect(await mocCARC20.feeToken(), signer);
      const feeTokenPriceProvider = PriceProviderMock__factory.connect(await mocCARC20.feeTokenPriceProvider(), signer);

      const acToken = ERC20Mock__factory.connect(await mocCARC20.acToken(), signer);
      // Fill users accounts with balance so that they can operate
      await Promise.all([deployer, alice, bob, charlie].map(address => acToken.mint(address, pEth(1000000000000))));

      mocBucketContracts.push({
        mocImpl: mocCARC20,
        mocQueue: MocQueue__factory.connect(await mocCARC20.mocQueue(), signer),
        mocCollateralToken: MocTC__factory.connect(await mocCARC20.tcToken(), signer),
        collateralAsset: acToken,
      });

      mocBucketContracts.push({
        mocImpl: mocCACoinbase,
        mocQueue: MocQueue__factory.connect(await mocCACoinbase.mocQueue(), signer),
        mocCollateralToken: MocTC__factory.connect(await mocCACoinbase.tcToken(), signer),
      });
      // add MoC Coinbase bucket to the MultiCollateralGuard
      await mocMultiCollateralGuard.addBucket(mocCACoinbase.address);

      for (let i = 2; i < amountBuckets; i++) {
        const { mocCARC20, acToken, tcToken } = await deployBucket({
          governorAddress,
          mocQueueAddress: await mocCACoinbase.mocQueue(), // TODO: should deploy queue here if one MocQueue per bucket
          mocCoreExpansionAddress: deployedMocExpansionContract.address,
          mocVendorsAddress: mocVendors.address,
          feeTokenAddress: feeToken.address,
          feeTokenPriceProviderAddress: feeTokenPriceProvider.address,
        });

        mocBucketContracts.push({
          mocImpl: mocCARC20,
          mocQueue: MocQueue__factory.connect(await mocCACoinbase.mocQueue(), signer), // TODO: should deploy queue here if one MocQueue per bucket
          collateralAsset: acToken,
          mocCollateralToken: tcToken,
        });

        // add new MoC bucket to the MultiCollateralGuard
        await mocMultiCollateralGuard.addBucket(mocCARC20.address);
      }

      const { mocPeggedTokens, priceProviders } = await deployAndAddPeggedTokensToMultiBuckets(
        mocBucketContracts.map(mocBucketContract => mocBucketContract.mocImpl),
        amountPegTokens,
        tpParams,
      );

      // register MoC buckets on the MocQueue
      // TODO: if it is only one MocQueue
      // await Promise.all(
      //   mocBucketContracts.map(mocBucketContract => mocQueue.registerBucket(mocBucketContract.mocImpl.address)),
      // );

      // register MultiCollateralGuard to MocQueue
      await Promise.all(
        mocBucketContracts.map(mocBucketContract =>
          mocBucketContract.mocQueue.setMocMultiCollateralGuard(mocMultiCollateralGuard.address),
        ),
      );

      // initialize vendor with 10% markup
      await mocVendors.connect(await ethers.getSigner(vendor)).setMarkup(pEth(0.1));

      return {
        mocBucketContracts,
        mocMultiCollateralGuard,
        mocPeggedTokens,
        priceProviders,
        mocVendors,
        feeToken,
        feeTokenPriceProvider,
      };
    });
  },
);
