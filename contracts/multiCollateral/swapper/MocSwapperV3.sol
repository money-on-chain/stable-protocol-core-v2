// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import { IMocSwapper } from "../../interfaces/IMocSwapper.sol";
import { IWrapper } from "../../interfaces/IWrapper.sol";
import { IV3SwapRouter } from "@uniswap/swap-router-contracts/contracts/interfaces/IV3SwapRouter.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title MocSwapperV3
 * @notice MocSwapper component to swap tokens using uniswapV3 protocol
 *
 */
contract MocSwapperV3 is IMocSwapper {
    // ------- Custom Errors -------
    error CoinbaseTransferFailed();

    // ------- Storage -------
    // uniswapV3 router contracts
    IV3SwapRouter public swapRouter;
    // coinbase RC20 wrapper. Used to swap coinbase on the exchange
    IWrapper public coinbaseWrapper;
    // swap fee for the exchange pool
    uint24 public fee;

    constructor(address swapRouter_, address coinbaseWrapper_, uint24 fee_) {
        swapRouter = IV3SwapRouter(swapRouter_);
        coinbaseWrapper = IWrapper(coinbaseWrapper_);
        fee = fee_;
    }

    /**
     * @inheritdoc IMocSwapper
     */
    function swapCoinbase(
        address tokenOut_,
        uint256 amountOutMin_,
        address recipient_
    ) external payable returns (uint256 amountOut) {
        coinbaseWrapper.deposit{ value: msg.value }();
        return _swap(address(coinbaseWrapper), tokenOut_, msg.value, amountOutMin_, recipient_);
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
        bool unwrap = tokenOut_ == address(0);
        amountOut = _swap(
            tokenIn_,
            unwrap ? address(coinbaseWrapper) : tokenOut_,
            amountIn_,
            amountOutMin_,
            unwrap ? address(this) : recipient_
        );

        if (unwrap) {
            coinbaseWrapper.withdraw(amountOut);
            // solhint-disable-next-line avoid-low-level-calls
            (bool success, ) = address(recipient_).call{ value: amountOut }("");
            if (!success) revert CoinbaseTransferFailed();
        }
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
        SafeERC20.safeApprove(IERC20(tokenIn_), address(swapRouter), amountIn_);
        IV3SwapRouter.ExactInputSingleParams memory params = IV3SwapRouter.ExactInputSingleParams({
            tokenIn: tokenIn_,
            tokenOut: tokenOut_,
            fee: fee,
            recipient: recipient_,
            amountIn: amountIn_,
            amountOutMinimum: amountOutMin_,
            sqrtPriceLimitX96: 0
        });

        // Execute the swap
        amountOut = swapRouter.exactInputSingle(params);
    }

    // @notice used to receive coinbase to unwrap it
    receive() external payable {}
}
