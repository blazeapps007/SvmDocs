---
sidebar_position: 3
---
# Contract Verification

Contract verification means publishing a deployed contract's source code on a block explorer, which recompiles it and
checks that the result matches the bytecode on-chain. A verified contract shows its source, ABI and a read/write UI
in the explorer, so users can check what the contract does before they interact with it. This is an important step
for transparency and trust in your dApp.

Verification does not replace an audit: it proves which code is deployed, not that the code is safe.

## [SVM EVM Scan](https://evmscan.steemvmscan.com)

SVM EVM Scan is SteemVM's EVM explorer, a Blockscout instance run by the SteemVM team. Contract verification is
permissionless and free, and needs no API key. For more information about the different block explorers, please
proceed to our [block explorers page](/develop/block-explorers).

It supports these verification methods:

- Solidity: flattened source code, standard JSON input, and multi-part files;
- Vyper: contract code, standard JSON input, and multi-part files.

### Web UI

Open the [verification page](https://evmscan.steemvmscan.com/contract-verification) (or the *Contract* tab of your
contract's address page), enter the contract address, choose a method and fill in the compiler version and settings
you used to compile.

### Hardhat

With [`@nomicfoundation/hardhat-verify`](https://hardhat.org/hardhat-runner/plugins/nomicfoundation-hardhat-verify)
(Hardhat 2), add SteemVM as a custom chain that points at the explorer's Etherscan-compatible API:

```js
// hardhat.config.js
require("@nomicfoundation/hardhat-toolbox");

module.exports = {
  solidity: "0.8.24",
  networks: {
    steemvm: {
      url: "https://evm.steemvmscan.com",
      chainId: 81630,
      accounts: [process.env.PRIVATE_KEY],
    },
  },
  etherscan: {
    // Blockscout needs no API key, but the plugin requires a non-empty value.
    apiKey: {
      steemvm: "empty",
    },
    customChains: [
      {
        network: "steemvm",
        chainId: 81630,
        urls: {
          apiURL: "https://evmscan.steemvmscan.com/api",
          browserURL: "https://evmscan.steemvmscan.com",
        },
      },
    ],
  },
};
```

Then verify a deployed contract, passing its constructor arguments if it has any:

```bash
npx hardhat verify --network steemvm <contract-address> <constructor-args...>
```

### Foundry

Use the `blockscout` verifier with the explorer's API URL:

```bash
forge verify-contract <contract-address> src/MyToken.sol:MyToken \
  --chain-id 81630 \
  --verifier blockscout \
  --verifier-url https://evmscan.steemvmscan.com/api/
```

Add `--constructor-args $(cast abi-encode "constructor(string,string)" "My Token" "MTK")` if the contract has
constructor arguments. You can also verify while deploying, by adding `--verify --verifier blockscout
--verifier-url https://evmscan.steemvmscan.com/api/` to `forge create` or `forge script ... --broadcast`.

:::tip
Compile with the exact compiler version, optimizer settings and EVM version you deployed with. A mismatch in any of
them is the most common reason verification fails.
:::
