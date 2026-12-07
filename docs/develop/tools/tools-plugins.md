---
sidebar_position: 4
---

# Tools and IDE Plugins

SteemVM is EVM-compatible, so the standard Ethereum development tools work with it. Point them at
`https://evm.steemvmscan.com` (chain ID `81630`) for mainnet, or at `http://localhost:8545` for a
[local node](/develop/testnet).

## Smart Contract Development Tools

- [Remix](https://remix.ethereum.org/)
is a free, browser-based Integrated Development Environment (IDE)
for writing, testing, and deploying smart contracts.
It is designed to make it easier for developers to get started with building decentralized applications (dApps)
by providing a simple and user-friendly interface for writing and deploying smart contracts.
With Remix, you can write, test, and deploy smart contracts written in Solidity.
It also includes debugging tools and a simulation environment
for testing contracts before deploying them to the blockchain.
To deploy to SteemVM, connect MetaMask to SteemVM and choose the injected provider (MetaMask) as the environment.
- [Foundry](https://getfoundry.sh/) is a Rust toolkit that enables fast, portable,
and modular application development for Ethereum and EVM-compatible chains.
It includes `forge` (build, test, deploy), `cast` (talk to any JSON-RPC, e.g.
`cast chain-id --rpc-url https://evm.steemvmscan.com` prints `81630`) and `anvil` (a local EVM).
- [Hardhat](https://hardhat.org/) is a JS/TS development environment for testing, developing, and deploying smart
contracts. Hardhat has many [plugins](https://hardhat.org/hardhat-runner/plugins) to aid further development,
including contract verification on SteemVM's explorer (see [Contract Verification](./contract-verifications.md)).

:::note
Local EVMs such as Hardhat Network and `anvil` do not include SteemVM's precompiles (bridge, name service, price
feed, staking, governance). Test contracts that call them on a local SteemVM node.
:::

## Open Sourced Contracts

- [OpenZeppelin Contracts](https://www.openzeppelin.com/contracts) contains battle-tested libraries of smart contracts
for Ethereum-compatible chains and includes the most used ERC standards.
- SteemVM's precompile interfaces are Solidity files in the SteemVM repository, ready to import:
[`ISteemBridge.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/steembridge/ISteemBridge.sol)
(bridge and name service, `0x…0900`) and
[`IOracleData.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/oracledata/IOracleData.sol)
(price feed, `0x…0902`). The standard Cosmos precompile interfaces (staking, distribution, bank, gov, ...) come from
[cosmos/evm](https://github.com/cosmos/evm/tree/main/precompiles).
See the [list of precompiles](/develop/smart-contracts/list-precompiles).

## IDE

- [Solidity by Nomic Foundation](https://marketplace.visualstudio.com/items?itemName=NomicFoundation.hardhat-solidity)
is a Visual Studio Code extension for Solidity with syntax highlighting, code completion, navigation and
inline compiler errors, with special support for Hardhat projects.
