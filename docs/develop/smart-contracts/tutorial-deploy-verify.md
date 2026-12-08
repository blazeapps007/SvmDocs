---
sidebar_position: 1
---

# Tutorial: Deploy and Verify a Contract

This tutorial builds a small contract that uses a SteemVM precompile, tests it, deploys it to mainnet and verifies its
source on the EVM explorer, all with [Foundry](https://getfoundry.sh/). The contract, `SteemTipJar`, forwards STEEM
to whichever address a Steem account is linked to through the [name service](./name-service.md).

You need:

- Foundry installed (`forge`, `cast`);
- an account with a little STEEM for gas (see [Get STEEM](/develop/get-steem)). Deploying this contract costs well
  under 0.01 STEEM;
- its private key in an environment variable, `PRIVATE_KEY`. Use a dedicated deployer key, not your main wallet.

## 1. Create the project

```bash
forge init steem-tip-jar
cd steem-tip-jar

# The steembridge precompile interface, from the SteemVM repository
curl -fsSL -o src/ISteemBridge.sol \
  https://raw.githubusercontent.com/blazeapps007/SteemVirtualMachine-EVM/release/v0.0.9/precompiles/steembridge/ISteemBridge.sol
```

Set the compiler in `foundry.toml`:

```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
solc_version = "0.8.28"
evm_version = "prague"

[rpc_endpoints]
steemvm = "https://evm.steemvmscan.com"
```

:::note
Mainnet runs release v0.0.8 (Prague rules) until the v0.0.9 upgrade height, after which the Osaka rules apply. Target
`prague` so the bytecode never uses an Osaka-only opcode such as `CLZ`; it runs unchanged after the upgrade.
:::

## 2. Write the contract

`src/SteemTipJar.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {STEEMBRIDGE_CONTRACT} from "./ISteemBridge.sol";

/// @notice Tip a Steem user by name: the STEEM sent goes to the address the name is linked to.
contract SteemTipJar {
    event Tipped(address indexed from, string steemAccount, address indexed to, uint256 amount);

    function tip(string calldata steemAccount) external payable {
        require(msg.value > 0, "nothing to tip");
        (address to, , ) = STEEMBRIDGE_CONTRACT.resolveName(steemAccount);
        require(to != address(0), "Steem account is not linked");
        (bool ok, ) = to.call{value: msg.value}("");
        require(ok, "transfer failed");
        emit Tipped(msg.sender, steemAccount, to, msg.value);
    }
}
```

Delete the template's `src/Counter.sol`, `test/Counter.t.sol` and `script/Counter.s.sol`, then build:

```bash
forge build
```

## 3. Test it

Foundry's test EVM has no SteemVM precompiles, so the test puts placeholder code at the precompile address and mocks
`resolveName`. `test/SteemTipJar.t.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {SteemTipJar} from "../src/SteemTipJar.sol";
import {ISteemBridge, STEEMBRIDGE_PRECOMPILE_ADDRESS} from "../src/ISteemBridge.sol";

contract SteemTipJarTest is Test {
    SteemTipJar jar;
    address alice = makeAddr("alice");

    function setUp() public {
        jar = new SteemTipJar();
        vm.etch(STEEMBRIDGE_PRECOMPILE_ADDRESS, hex"00");
    }

    function test_TipsLinkedAccount() public {
        vm.mockCall(
            STEEMBRIDGE_PRECOMPILE_ADDRESS,
            abi.encodeCall(ISteemBridge.resolveName, ("alice")),
            abi.encode(alice, uint64(7), uint64(100))
        );
        jar.tip{value: 1 ether}("alice");
        assertEq(alice.balance, 1 ether);
    }

    function test_RevertsForUnlinkedAccount() public {
        vm.mockCall(
            STEEMBRIDGE_PRECOMPILE_ADDRESS,
            abi.encodeCall(ISteemBridge.resolveName, ("nobody")),
            abi.encode(address(0), uint64(0), uint64(0))
        );
        vm.expectRevert("Steem account is not linked");
        jar.tip{value: 1 ether}("nobody");
    }
}
```

```bash
forge test -vv
```

To test against the real precompile, run a [local SteemVM node](/develop/testnet) and point a script or `cast` at it.

## 4. Deploy

Check the network first, then deploy:

```bash
cast chain-id --rpc-url steemvm                                  # 81630
cast balance $(cast wallet address --private-key $PRIVATE_KEY) --rpc-url steemvm --ether

forge create src/SteemTipJar.sol:SteemTipJar \
  --rpc-url steemvm \
  --private-key $PRIVATE_KEY \
  --broadcast
```

`forge create` prints `Deployed to: 0x…`. Save it as `TIPJAR`. Blocks come about every 6.5 seconds and are final
once committed, so the contract is usable as soon as the receipt arrives.

## 5. Verify the source

SVM EVM Scan is a Blockscout instance. Verification is free and needs no API key:

```bash
forge verify-contract $TIPJAR src/SteemTipJar.sol:SteemTipJar \
  --chain-id 81630 \
  --verifier blockscout \
  --verifier-url https://evmscan.steemvmscan.com/api/
```

Foundry submits the standard JSON input with your exact compiler settings. Open
`https://evmscan.steemvmscan.com/address/<TIPJAR>` and the *Contract* tab shows the source with a green check, plus
*Read* and *Write* tabs. You can also verify in the same step as deploying by adding
`--verify --verifier blockscout --verifier-url https://evmscan.steemvmscan.com/api/` to `forge create`.

If verification fails, the most common cause is a different compiler version, optimizer setting or EVM version from
the one used to deploy. See [Contract verification](/develop/tools/contract-verifications) for the web UI and Hardhat.

## 6. Use it

```bash
# Is @someaccount linked? (address(0) means no)
cast call 0x0000000000000000000000000000000000000900 \
  "resolveName(string)(address,uint64,uint64)" someaccount --rpc-url steemvm

# Tip 0.1 STEEM to @someaccount through the contract
cast send $TIPJAR "tip(string)" someaccount --value 0.1ether \
  --rpc-url steemvm --private-key $PRIVATE_KEY
```

The transaction and its `Tipped` event appear on the explorer.

## Doing the same with Hardhat

- Network: `url: "https://evm.steemvmscan.com"`, `chainId: 81630` (see [Smart contracts](./index.md#deploy-with-hardhat)).
- Verification: `@nomicfoundation/hardhat-verify` with a custom chain whose `apiURL` is
  `https://evmscan.steemvmscan.com/api` (see [Contract verification](/develop/tools/contract-verifications#hardhat)).
- Set `evmVersion: "prague"` in the `solidity.settings` block for the reason above.

## Next steps

- Read the [Differences from Ethereum](/develop/differences-from-ethereum), especially the gas notes.
- Explore the [steembridge](./precompiles/steembridge.md) and [oracledata](./precompiles/oracledata.md) precompiles.
- Plan for production on the [Mainnet](/develop/mainnet) page.
