// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockTUSD8 is ERC20 {
    constructor() ERC20("Test USD8", "tUSD8") {
        _mint(msg.sender, 1_000_000 ether);
    }
}
