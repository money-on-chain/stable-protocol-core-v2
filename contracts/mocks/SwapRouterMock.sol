// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.20;

import { ISwapRouter } from "../interfaces/ISwapRouter.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract SwapRouterMock is ISwapRouter {
    uint256 public price = 1 ether;

    function exactInputSingle(
        ISwapRouter.ExactInputSingleParams calldata params
    ) external payable returns (uint256 amountOut) {
        SafeERC20.safeTransferFrom(IERC20(params.tokenIn), msg.sender, address(this), params.amountIn);

        amountOut = (params.amountIn * price) / 10 ** 18;
        require(amountOut >= params.amountOutMinimum, "AOM");

        SafeERC20.safeTransfer(IERC20(params.tokenOut), params.recipient, amountOut);
    }

    function setPrice(uint256 price_) external {
        price = price_;
    }
}
