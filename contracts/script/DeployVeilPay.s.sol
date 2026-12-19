// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {VeilPayVault} from "../src/VeilPayVault.sol";

/// @title DeployVeilPay
/// @notice Deploys VeilPayVault to BSC Testnet (chainId 97), defaulting to the official
///         Zama/HackQuest `cUSDCMock` ERC-7984 proxy address.
/// @dev    Required env var: `PRIVATE_KEY` (deployer wallet key — never hardcoded!).
///         Optional env vars:
///           - `CUSDC_ADDRESS` (defaults to 0xbD875FBC6048461f703691793049Da082CeF9e78)
///           - `INITIAL_OWNER` (defaults to deployer address derived from PRIVATE_KEY)
contract DeployVeilPay is Script {
    address public constant DEFAULT_BSC_TESTNET_CUSDC = 0xbD875FBC6048461f703691793049Da082CeF9e78;

    function run() external returns (VeilPayVault vault) {
        uint256 deployerPk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPk);
        address tokenAddr = vm.envOr("CUSDC_ADDRESS", DEFAULT_BSC_TESTNET_CUSDC);
        address initialOwner = vm.envOr("INITIAL_OWNER", deployer);

        console2.log("=== VeilPayVault Deployment ===");
        console2.log("Chain ID:      ", block.chainid);
        console2.log("Deployer:      ", deployer);
        console2.log("Token (cUSDC): ", tokenAddr);
        console2.log("Initial Owner: ", initialOwner);

        vm.startBroadcast(deployerPk);
        vault = new VeilPayVault(tokenAddr, initialOwner);
        vm.stopBroadcast();

        console2.log("VeilPayVault:  ", address(vault));
        console2.log("Protocol ID:   ", vault.confidentialProtocolId());
        console2.log("");
        console2.log("Verify on BscScan Testnet:");
        console2.log(
            string.concat(
                "forge verify-contract ",
                vm.toString(address(vault)),
                " src/VeilPayVault.sol:VeilPayVault --chain 97 --constructor-args $(cast abi-encode \"constructor(address,address)\" ",
                vm.toString(tokenAddr),
                " ",
                vm.toString(initialOwner),
                ") --etherscan-api-key $BSCSCAN_API_KEY"
            )
        );
    }
}
