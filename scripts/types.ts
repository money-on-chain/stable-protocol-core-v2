import { BigNumber } from "ethers";
import { Address } from "hardhat-deploy/dist/types";

export type TPParams = {
  // if it is needed to deploy a TP contract, use this artifact. By default MocRC20
  artifact?: string;
  // token name, optional for existent TP
  name?: string;
  // token symbol, optional for existent TP
  symbol?: string;
  // Pegged Token price provider contract address, optional for existent TP
  priceProvider?: Address;
  // Pegged Token target coverage [PREC]
  ctarg: BigNumber;
  // additional fee pct applied on mint [PREC]
  mintFee: BigNumber;
  // additional fee pct applied on redeem [PREC]
  redeemFee: BigNumber;
  // initial Pegged Token exponential moving average [PREC]
  initialEma: BigNumber;
  // Pegged Token smoothing factor [PREC]
  smoothingFactor: BigNumber;
};

export type DeployParameters = {
  coreParams: {
    // protected coverage threshold [PREC]
    protThrld: BigNumber;
    // liquidation coverage threshold [PREC]
    liqThrld: BigNumber;
    // amount of time to wait for next ema calculation
    emaCalculationTimeSpan: number;
    // pct of the gain because Pegged Tokens devaluation that is transferred in Collateral Asset to Moc Fee Flow during the settlement [PREC]
    successFee: BigNumber;
    // pct of the gain because Pegged Tokens devaluation that is returned in Pegged Tokens to appreciation beneficiary during the settlement [PREC]
    appreciationFactor: BigNumber;
    // pct interest charged to TC holders on the total collateral in the protocol [PREC]
    tcInterestRate: BigNumber;
    // amount of time to wait for next TC interest payment
    tcInterestPaymentTimeSpan: number;
    // amount of time that have to elapse for the linear decay factor to be 0
    decayTimeSpan: number;
    // max amount of gas forwarded on AC transfer(only for coinbase flavor)
    transferMaxGas?: number;
    // RC20 only. If false, operation's recipient field must be msg.sender or the tx will revert
    allowDifferentRecipient?: boolean;
  };
  settlementParams: {
    // time between settlements
    settlementTimeSpan: number;
  };
  feeParams: {
    // pct retain on fees to be re-injected as Collateral, while paying fees with AC [PREC]
    feeRetainer: BigNumber;
    // additional fee pct applied on mint Collateral Tokens operations [PREC]
    tcMintFee: BigNumber;
    // additional fee pct applied on redeem Collateral Tokens operations [PREC]
    tcRedeemFee: BigNumber;
    // additional fee pct applied on swap a Pegged Token for another Pegged Token [PREC]
    swapTPforTPFee: BigNumber;
    // additional fee pct applied on swap a Pegged Token for Collateral Token [PREC]
    swapTPforTCFee: BigNumber;
    // additional fee pct applied on swap Collateral Token for a Pegged Token [PREC]
    swapTCforTPFee: BigNumber;
    // additional fee pct applied on redeem Collateral Token and Pegged Token [PREC]
    redeemTCandTPFee: BigNumber;
    // additional fee pct applied on mint Collateral Token and Pegged Token [PREC]
    mintTCandTPFee: BigNumber;
    // pct applied on the top of the operation`s fee when using Fee Token as fee payment method [PREC]
    // e.g. if tcMintFee = 1%, feeTokenPct = 50% => qFeeToken = 0.5%
    feeTokenPct: BigNumber;
  };
  ctParams: {
    // collateral token name
    name: string;
    // collateral token symbols
    symbol: string;
  };
  // only for initialization in testnet
  tpParams?: {
    tpParams: TPParams[];
  };
  mocAddresses: {
    // collateral asset token address, only used for RC20 implementation
    collateralAssetAddress?: Address;
    // the address that will define when a change contract is authorized
    governorAddress: Address;
    // the address that is authorized to pause this contract
    pauserAddress: Address;
    // the Fee Token contract address used as an alternative method for paying fees instead of collateral asset
    feeTokenAddress: Address;
    // the Fee Token price provider contract address
    feeTokenPriceProviderAddress: Address;
    // moc Fee Flow contract address
    mocFeeFlowAddress: Address;
    // moc appreciation beneficiary Address
    mocAppreciationBeneficiaryAddress: Address;
    // address authorized to change a vendor markup
    vendorsGuardianAddress: Address;
    // TC interest collector address
    tcInterestCollectorAddress: Address;
    // max absolute operation provider address
    maxAbsoluteOpProviderAddress: Address;
    // max operation difference provider address
    maxOpDiffProviderAddress: Address;
    // address who receives the funds when the coinbase unlock fails(only for coinbase flavor)
    coinbaseFailedTransferFallback?: Address;
  };
  queueParams: {
    // min amount of blocks the Operation should wait in the Queue before execution
    minOperWaitingBlk: number;
    // max amount of blocks the Operation should wait in the Queue. Even if there is no price update
    // it can be executed after this amount of blocks
    maxOperWaitingBlk: number;
    // max amount of Operations that can be executed on a single batch
    maxOperPerBatch: number;
    // switches the way that price providers trigger the queue execution using the last publication block
    // false: use the minimum, so operations enqueued before the oldest price are executed. New operations
    //  have to wait until all the prices are updated
    // true: use the maximum, so operations enqueued before the newest price are executed. New operations
    //  have to wait until only one price is updated
    useMaxLastPublicationBlock: boolean;
    execCostParams: {
      tpMintExecCost: BigNumber;
      tpRedeemExecCost: BigNumber;
      tcMintExecCost: BigNumber;
      tcRedeemExecCost: BigNumber;
      swapTPforTPExecCost: BigNumber;
      swapTPforTCExecCost: BigNumber;
      swapTCforTPExecCost: BigNumber;
      redeemTCandTPExecCost: BigNumber;
      mintTCandTPExecCost: BigNumber;
    };
  };
  liquidationParams: {
    // exchange to swap AC tokens on multiCollateral rebalance
    swapRouterAddress: Address;
    // coinbase RC20 wrapper. Used to swap coinbase on the exchange on multiCollateral rebalance
    coinbaseRC20WrapperAddress: Address;
    // coinbase micro liquidation execution fee. Paid from the micro liquidated bucket to the executor
    microLiquidationExecCost: BigNumber;
    // bucket AC to coinbase price provider
    acCoinbasePriceProviderAddress: Address;
    // peek the max amount of AC that can be rebalanced on a single operation
    maxACtoSwapProviderAddress: Address;
    // target coverage to reach during a micro liquidation [PREC]
    rtcThrld: BigNumber;
    // thrld_ to trigger the micro liquidation [PREC]
    microLiquidationThrld: BigNumber;
    // additional pct of AC sent to the target bucket during a micro liquidation [PREC]
    penaltyRate: BigNumber;
    // coinbase liquidation execution fee. Paid from the liquidated bucket to the executor
    liquidationExecCost: BigNumber;
  };
  // gas limit applied for each tx during deployment
  // Hardhat gas limit config cannot be used because we are using ethers.js library. https://github.com/NomicFoundation/hardhat/pull/2406
  gasLimit: number;
};
