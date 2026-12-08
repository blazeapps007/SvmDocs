---
sidebar_position: 0
---

# Technical Architecture

SteemVM (Steem Virtual Machine) is a Proof-of-Stake blockchain that brings the Steem blockchain's STEEM token
onto a smart-contract platform that is fully compatible with the Ethereum Virtual Machine (EVM).
It is built with the [Cosmos SDK](https://github.com/cosmos/cosmos-sdk/) (v0.54.5)
and runs on the [CometBFT](https://github.com/cometbft/cometbft) consensus engine (v0.39.4),
which gives it instant finality and ~6 second blocks.
The Ethereum execution layer comes from [cosmos/evm](https://github.com/cosmos/evm) (v0.7.5 in release v0.0.9).

Steem is a fast, fee-less social blockchain, but it has no virtual machine: you cannot write contracts against STEEM.
SteemVM fixes that. STEEM sent to the gateway account `@svm.bank` on Steem is attested by SteemVM's validators and
minted 1:1 as `asteem`, the chain's native gas and staking token (SBD is bridged the same way, as `asbd`).
From there it behaves like any EVM-native asset: send it from MetaMask, use it in Solidity contracts, stake it,
or bridge it back out to Steem.

Users can send both Cosmos and Ethereum transactions, and developers can use existing Ethereum tooling (MetaMask,
Remix, Hardhat, Foundry, ethers.js) unchanged. SteemVM achieves this by:

* Using the standard [modules](https://docs.cosmos.network/sdk/v0.53/build/building-modules/intro)
of the [Cosmos SDK](https://docs.cosmos.network/) for accounts, staking, governance and distribution.
* Implementing CometBFT's Application Blockchain Interface ([ABCI](https://docs.cometbft.com/v0.38/spec/abci/))
to manage the blockchain.
* Using [`go-ethereum`](https://github.com/ethereum/go-ethereum) (through cosmos/evm) as a library for EVM execution.
* Exposing a fully compatible Ethereum [JSON-RPC](/develop/api/ethereum-json-rpc/methods) layer
for existing Ethereum clients and tooling.
* Adding its own modules for the Steem bridge, a Steem name service, validator identity and an on-chain price feed.

## Chain at a glance

| | |
| :-- | :-- |
| Cosmos chain ID | `SteemVM-Manaslu-81630` |
| EVM chain ID | `81630` (`0x13ede`) |
| Native token | STEEM, base denom `asteem` (18 decimals) |
| Bridged SBD | `asbd` (18 decimals), also an ERC-20 at `0x0000000000000000000000000000000000000901` |
| Address prefix | `steem` (`steem1…`, `steemvaloper1…`, `steemvalcons1…`) |
| Key type | `eth_secp256k1`, BIP44 coin type 60 (MetaMask-compatible) |
| Inflation | none: every STEEM on the chain was bridged in from Steem |
| Gateway on Steem | `@svm.bank`, a multisig held by the validators |

## Cosmos SDK

SteemVM is a sovereign Cosmos SDK chain with its own validator set and native token.
It uses the standard SDK modules (auth, bank, staking, distribution, gov, slashing, authz, feegrant, upgrade, vesting
and others), the cosmos/evm modules (`evm`, `feemarket`, `erc20`), the IBC modules, and its own modules:

* **`steembridge`** (Go package `x/oracle/bridge`): the Steem↔SteemVM bridge.
* **SvmNS** (also in `x/oracle/bridge`): the Steem name service and the validator identity check.
* **`oracledata`** (`x/oracle/data`): a commit-reveal price feed for STEEM/USD, SBD/USD, STEEM/SBD
  and Steem's feed price.
* **`oracle`** (`x/oracle`): one slashing engine for both oracle duties (price feed and bridge attestations).

Check out the [list of modules](modules/index.md) to see what each module does.

## CometBFT and ABCI

[CometBFT](https://github.com/cometbft/cometbft) (formerly Tendermint Core) consists of two chief technical components:
a blockchain consensus engine and a generic application interface.
The consensus engine ensures that the same transactions are recorded on every machine in the same order.
The application interface, the [Application Blockchain Interface (ABCI)](https://docs.cometbft.com/v0.38/spec/abci/),
lets the state machine (`steemvmd`) run as an application that CometBFT drives.

CometBFT is a Byzantine fault tolerant engine: a block is final as soon as validators holding more than 2/3
of the voting power have signed it. There are no forks and no probabilistic finality as on proof-of-work chains.

## Steem bridge

The bridge is **attestation-based**, not a light client. Every bonded validator runs an off-chain oracle client that
watches Steem's last irreversible block and submits attestations to SteemVM. An event resolves once validators
holding at least **2/3 of the bonded voting power** have attested the same facts.

* **Bridge in:** send STEEM or SBD on Steem to `svm.bank` with the memo `svm-deposit <address>` (or just the address,
  `steem1…` or `0x…`). Once attested, the chain mints `asteem` or `asbd` to that address, minus a 0.25% bridge fee.
* **Bridge out:** `MsgBridgeOut` (or the `bridgeOut` function of the steembridge precompile, for STEEM) burns the
  coins and records a withdrawal. The validators' oracle clients pay it from `svm.bank` as one Steem transaction,
  signed through the validator multisig, and then attest the payout. A withdrawal nobody pays within about 3.5 days
  is refunded automatically.
* **No unbacked supply:** the chain never lets more of an asset be bridged out than was bridged in.

See the [steembridge module](/protocol/modules/steembridge) for the details,
and [svm.bank multisig](/validate/svm-bank-multisig) for how payouts are signed.

## Fees and governance

Transaction fees are split every block: 25% to the community pool, 25% burned and the rest to stakers. The 0.25%
bridge fee goes entirely to stakers. Validator attestations ride free. See
[Fees, burn and supply](fees-and-burn.md) and the [ante handler](modules/ante.md).

Every parameter changes through on-chain [governance](modules/gov.md), and software upgrades happen in place at a
height set by a governance proposal (see [Upgrades](modules/upgrade.md)). Mainnet runs release v0.0.8; v0.0.9, its
first in-place upgrade, will be proposed as governance proposal #3.

## Name service and validator identity

The name service, SvmNS, has its own page: see [SvmNS](modules/svmns.md).

A Steem user links their username to a SteemVM address by sending `0.001 STEEM` to `svm.bank` with the memo
`svm-register <address>`. Validators attest the transfer, and the owner of the address then confirms the link
(`MsgConfirmName`, or `confirmName` on the precompile). Contracts can resolve a Steem username on-chain.

The name service is also how SteemVM knows who its validators are. A validator's moniker must be an active Steem
name owned by its operator account. Until the v0.0.9 upgrade its `details` must also carry that Steem account's owner,
active and posting public keys; from v0.0.9 `details` is free text. The rule is enforced inside x/staking's message
server (`app/stakinggate`), so it holds on every route: direct transactions, interchain accounts, governance and the
staking precompile (authz can't carry validator messages at all). There are no anonymous validators. See
[Staking and slashing](modules/staking.md#validator-identity-gate).

## Price oracle

Validators also run a commit-reveal price feed (`x/oracle/data`). Every 600 blocks they submit prices for
STEEM/USD and SBD/USD (from CoinMarketCap or CoinGecko) and STEEM/SBD and Steem's feed price (from a Steem node).
The chain stores the power-weighted median once validators holding at least 50% of the bonded power have voted.
Contracts read the prices through the `oracledata` precompile at `0x0000000000000000000000000000000000000902`.
See the [oracle module](/protocol/modules/oracle) and [Run the oracle client](/validate/oracle).

## EVM compatibility

SteemVM supports all EVM state transitions with the same developer experience as Ethereum, including:

* Ethereum's transaction format, wrapped as a Cosmos SDK `MsgEthereumTx`
* Ethereum's `secp256k1` keys (`eth_secp256k1`) in the Cosmos keyring, so one key works in MetaMask and the CLI
* A `StateDB` for EVM state updates and queries
* The Ethereum [JSON-RPC](/develop/api/ethereum-json-rpc) API for wallets and tooling
* The Osaka hardfork rules from release v0.0.9 (including the EIP-7825 per-transaction gas cap of 16,777,216)
* Precompiled contracts that expose staking, distribution, governance, bank, IBC, the Steem bridge
  and the price feed to Solidity (see the [list of precompiles](/develop/smart-contracts/list-precompiles))

Most of this lives in the [EVM module](modules/evm.md). For how EVM compatibility works on a Cosmos chain, read:

* [Accounts](./concepts/accounts.md)
* [Gas and Fees](./concepts/gas-and-fees.md)
* [Tokens](./concepts/tokens.md)
* [Transactions](./concepts/transactions.md)

## Contributing

Start by running a local node with the [SteemVM CLI](/protocol/steemvmd-cli) and interacting with it through the
supported [clients](/develop/api). Then you can:

* Read the source and open issues in the
  [SteemVM repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM)
* [Run a validator](/validate/mainnet) and its oracle client
* [Report bugs](bugs.md), security issues included (all reports are public)
