// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import { IMocSwapper } from "../../interfaces/IMocSwapper.sol";
import { IPermit2 } from "../../interfaces/IPermit2.sol";
import { IUniversalRouter } from "@uniswap/universal-router/contracts/interfaces/IUniversalRouter.sol";
import { IHooks } from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import { PoolKey } from "@uniswap/v4-core/src/types/PoolKey.sol";
import { Currency } from "@uniswap/v4-core/src/types/Currency.sol";
import { IV4Router } from "@uniswap/v4-periphery/src/interfaces/IV4Router.sol";
import { Actions } from "@uniswap/v4-periphery/src/libraries/Actions.sol";
import { Commands } from "@uniswap/universal-router/contracts/libraries/Commands.sol";
import { Constants } from "@uniswap/universal-router/contracts/libraries/Constants.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title MocSwapperV4
 * @notice MocSwapper component to swap tokens using uniswapV4 protocol
 *
 */
contract MocSwapperV4 is IMocSwapper {
    uint256 public constant DEADLINE = 20;
    // ------- Storage -------
    // uniswap universal router
    IUniversalRouter public universalRouter;
    // handle token allowances for transfers through the universal router
    IPermit2 public permit2;
    // swap fee for the exchange pool
    uint24 public fee;
    // ticks that involve positions must be a multiple of tick spacing
    int24 public tickSpacing;
    // the hooks of the pool
    IHooks public hooks;

    constructor(address universalRouter_, address permit2_, uint24 fee_, int24 tickSpacing_, address hooks_) {
        universalRouter = IUniversalRouter(universalRouter_);
        permit2 = IPermit2(permit2_);
        fee = fee_;
        tickSpacing = tickSpacing_;
        hooks = IHooks(hooks_);
    }

    /**
     * @inheritdoc IMocSwapper
     */
    function swapCoinbase(
        address tokenOut_,
        uint256 amountOutMin_,
        address recipient_
    ) external payable returns (uint256 amountOut) {
        amountOut = _swap(Constants.ETH, tokenOut_, msg.value, amountOutMin_, recipient_);
    }

    /**
     * @inheritdoc IMocSwapper
     */
    function swapRC20(
        address tokenIn_,
        address tokenOut_,
        uint256 amountIn_,
        uint256 amountOutMin_,
        address recipient_
    ) external returns (uint256 amountOut) {
        SafeERC20.safeApprove(IERC20(tokenIn_), address(permit2), amountIn_);
        permit2.approve(tokenIn_, address(universalRouter), uint160(amountIn_), uint48(block.timestamp));
        amountOut = _swap(tokenIn_, tokenOut_, amountIn_, amountOutMin_, recipient_);
    }

    /**
     * @notice swap RC20 token.
     * @param tokenIn_ RC20 token to send. If address(0) use the coinbase wrapper
     * @param tokenOut_ RC20 token to receive. If address(0) use the coinbase wrapper
     * @param amountIn_ amount of tokens to swap
     * @param amountOutMin_ minimum amount of tokens to receive
     * @param recipient_ address who receives the tokens
     * @return amountOut amount of RC20 tokens received
     */
    function _swap(
        address tokenIn_,
        address tokenOut_,
        uint256 amountIn_,
        uint256 amountOutMin_,
        address recipient_
    ) internal returns (uint256 amountOut) {
        Currency currency0;
        Currency currency1;
        Currency currencyIn = Currency.wrap(tokenIn_);
        Currency currencyOut = Currency.wrap(tokenOut_);
        bool zeroForOne;
        // the PoolKey ID is built by ordering the token addresses, currency0 must be the lowest number
        if (tokenIn_ < tokenOut_) {
            currency0 = currencyIn;
            currency1 = currencyOut;
            zeroForOne = true;
        } else {
            currency1 = currencyIn;
            currency0 = currencyOut;
            zeroForOne = false;
        }

        PoolKey memory poolKey = PoolKey({
            currency0: currency0,
            currency1: currency1,
            fee: fee,
            tickSpacing: tickSpacing,
            hooks: hooks
        });
        // encode the Universal Router command
        bytes memory commands = abi.encodePacked(uint8(Commands.V4_SWAP));
        bytes[] memory inputs = new bytes[](1);

        // encode V4Router actions
        bytes memory actions = abi.encodePacked(
            // this action specifies that we want to perform an exact input swap using a single pool
            uint8(Actions.SWAP_EXACT_IN_SINGLE),
            // this action ensures all input tokens involved in the swap are properly paid
            uint8(Actions.SETTLE_ALL),
            // this final action collects all output tokens after the swap is complete
            uint8(Actions.TAKE_ALL)
        );

        // prepare parameters for each action
        bytes[] memory params = new bytes[](3);
        params[0] = abi.encode(
            IV4Router.ExactInputSingleParams({
                poolKey: poolKey,
                zeroForOne: zeroForOne, // true if we're swapping currency0 for currency1
                amountIn: uint128(amountIn_),
                amountOutMinimum: uint128(amountOutMin_),
                hookData: bytes("") // no hook data needed
            })
        );
        params[1] = abi.encode(tokenIn_, amountIn_);
        params[2] = abi.encode(tokenOut_, amountOutMin_);

        // combine actions and params into inputs
        inputs[0] = abi.encode(actions, params);

        // execute the swap
        // use recommended deadline: https://docs.uniswap.org/contracts/v4/quickstart/swap#35-executing-the-swap
        universalRouter.execute{ value: msg.value }(commands, inputs, block.timestamp + DEADLINE);

        // transfer tokenOut to the recipient
        amountOut = currencyOut.balanceOfSelf();
        currencyOut.transfer(recipient_, amountOut);
    }

    // @notice used to receive coinbase
    receive() external payable {}
}
