import { ContractReceipt, ContractTransaction } from "ethers";
import { HardhatRuntimeEnvironment } from "hardhat/types/runtime";
import { Address } from "hardhat-deploy/types";
import { BigNumber } from "@ethersproject/bignumber";
import { DeployParameters, TPParams } from "./types";
export declare const CONSTANTS: {
    ZERO_ADDRESS: string;
    MAX_UINT256: BigNumber;
    MAX_BALANCE: BigNumber;
    PRECISION: BigNumber;
    ONE: BigNumber;
};
export declare const DEFAULT_ADMIN_ROLE = "0x0000000000000000000000000000000000000000000000000000000000000000";
export declare const MINTER_ROLE: string;
export declare const BURNER_ROLE: string;
export declare const PAUSER_ROLE: string;
export declare const ENQUEUER_ROLE: string;
export declare const noVendor: string;
export declare const waitForTxConfirmation: (tx: Promise<ContractTransaction>, confirmations?: number) => Promise<ContractReceipt>;
export declare const deployUUPSArtifact: ({ hre, artifactBaseName, contract, initializeArgs, }: {
    hre: HardhatRuntimeEnvironment;
    artifactBaseName?: string | undefined;
    contract: string;
    initializeArgs?: any[] | undefined;
}) => Promise<import("hardhat-deploy/dist/types").DeployResult>;
export declare const deployCollateralToken: (artifactBaseName: string) => (hre: HardhatRuntimeEnvironment) => Promise<boolean>;
export declare const deployQueue: (hre: HardhatRuntimeEnvironment, artifactBaseName: string, mocMultiCollateralGuard: Address) => Promise<import("hardhat-deploy/dist/types").DeployResult>;
export declare const deployMultiCollateralGuard: (artifactBaseName: string) => (hre: HardhatRuntimeEnvironment) => Promise<boolean>;
export declare const getGovernorAddresses: (hre: HardhatRuntimeEnvironment) => Promise<{
    governorAddress: string;
    interimGovernor: string;
}>;
export declare const deployVendors: (artifactBaseName: string) => (hre: HardhatRuntimeEnvironment) => Promise<boolean>;
export declare const getNetworkDeployParams: (hre: HardhatRuntimeEnvironment) => DeployParameters;
export declare const addMissingPriceProviders: ({ hre, tpParams, gasLimit, }: {
    hre: HardhatRuntimeEnvironment;
    tpParams: TPParams[];
    gasLimit: number;
}) => Promise<void>;
export declare const addPeggedTokens: (hre: HardhatRuntimeEnvironment, governorAddress: string, mocCore: any, tpParams: any) => Promise<void>;
export declare const deployCARC20: (hre: HardhatRuntimeEnvironment, mocCARC20Variant: string, ctVariant: string, extraInitParams?: {}) => Promise<void>;
export declare const deployCARC20With: (hre: HardhatRuntimeEnvironment, mocCARC20Variant: string, extraInitParams: {} | undefined, deployParameters: DeployParameters, tcTokenAddress: Address, mocQueueAddress: Address) => Promise<any>;
