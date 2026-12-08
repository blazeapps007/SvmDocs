# `evm`

## Abstract

This document specifies the Ethereum Virtual Machine (EVM) module, `x/vm` of
[cosmos/evm](https://github.com/cosmos/evm), as it runs on SteemVM. SteemVM release v0.0.9 uses cosmos/evm **v0.7.5**;
mainnet runs v0.7.3 until the v0.0.9 upgrade, which still has to pass governance (it will be proposed as proposal #3).

Smart contracts on SteemVM are ordinary Ethereum contracts. The module executes Ethereum transactions with
go-ethereum's EVM, keeps contract code and storage in the Cosmos SDK state, and serves the Ethereum JSON-RPC API, so
existing tools (MetaMask, Hardhat, Foundry, ethers.js, Remix) work unchanged against EVM chain ID `81630`
(`0x13ede`). Gas is paid in STEEM (`asteem`, 18 decimals), which is also `msg.value` and the balance that
`eth_getBalance` returns.

The EVM is also connected to the rest of the chain through **precompiles**: contracts at fixed addresses that run
native Go code, such as staking, governance and SteemVM's Steem bridge. See
[Precompiles](/develop/smart-contracts/precompiles).

## Contents

1. **[Concepts](#concepts)**
2. **[State](#state)**
3. **[State Transitions](#state-transitions)**
4. **[Transactions](#transactions)**
5. **[ABCI](#abci)**
6. **[Hooks](#hooks)**
7. **[Events](#events)**
8. **[Parameters](#parameters)**
9. **[Client](#client)**

## Concepts

### EVM

The Ethereum Virtual Machine is a stack-based, deterministic machine that runs contract bytecode. Every node runs the
same code on the same inputs and reaches the same state. Contracts are written in a high-level language such as
Solidity or Vyper and compiled to EVM bytecode.

cosmos/evm doesn't reimplement the EVM. It embeds go-ethereum's interpreter and supplies the parts that differ on a
Cosmos chain: the state database, the chain configuration, the block context, gas and fee handling, and the
precompiles.

#### State

Ethereum's state is a mapping from addresses to accounts. On SteemVM, account state is split across modules:

- `x/auth` holds the account itself (address, sequence = nonce, public key);
- `x/bank` holds the balance: an account's STEEM balance is its `asteem` bank balance, and the EVM reads and writes
  it through the bank module;
- `x/vm` holds contract code (by code hash) and contract storage.

Cosmos SDK state is committed in IAVL trees, not in Ethereum's Merkle-Patricia trie.

#### Accounts

There are two kinds of account, as on Ethereum:

- **Externally owned accounts**, controlled by an `eth_secp256k1` key. The same 20 bytes are the `0x…` address and
  the `steem1…` address. Keys use BIP44 coin type 60, so a mnemonic gives the same account in `steemvmd` and
  MetaMask.
- **Contract accounts**, which have code. The module stores the code hash of each contract account.

#### Executing EVM bytecode

A contract call or creation runs in a new EVM instance built for the transaction from:

- the **block context**: coinbase (the block proposer's address), gas limit, block number, time, base fee;
- the **transaction context**: origin and gas price;
- the **chain configuration**: which hardforks are active (see [Chain Config](#chain-config));
- the **StateDB**, backed by the Cosmos stores.

### SteemVM as a go-ethereum implementation

SteemVM implements Ethereum's [execution APIs](https://ethereum.org/en/developers/docs/apis/json-rpc/) on top of
CometBFT, so it behaves like an Ethereum node to clients. Notable differences:

- **Finality**: CometBFT finalizes a block when it is committed (~6 s). There are no reorgs, uncles or pending
  forks.
- **Fees**: the base fee comes from the [feemarket](feemarket.md) module, with a 1 gwei floor, and isn't burned by
  the EVM. SteemVM's [fee split](./steembridge.md#fee-split-and-burn) burns 25% of all fees.
- **Coinbase**: the block proposer, not a miner.

#### JSON-RPC

Nodes serve the Ethereum JSON-RPC API over HTTP (port `8545`) and WebSocket (`8546`) when it is enabled. The public
mainnet endpoints are <https://evm.steemvmscan.com> and `wss://evm-ws.steemvmscan.com`. See
[Ethereum JSON-RPC](/develop/api/ethereum-json-rpc) and
[configuration](../steemvmd-cli/configuration.mdx#running-the-json-rpc-server).

For example, an `eth_call` to read the SBD ERC-20 balance of an address:

```bash
curl -s -X POST -H 'content-type: application/json' https://evm.steemvmscan.com --data '{
  "jsonrpc":"2.0","id":1,"method":"eth_call",
  "params":[{"to":"0x0000000000000000000000000000000000000901",
             "data":"0x70a08231000000000000000000000000<20-byte address without 0x>"},"latest"]}'
```

#### StateDB

The `StateDB` interface is go-ethereum's view of state. cosmos/evm implements it on top of the Cosmos stores
(`x/vm/statedb`). During a transaction, changes are kept in memory with journaled snapshots, so a reverted call frame
can be rolled back. When the transaction succeeds, the changes are written to the stores; when it fails, they are
discarded and only the gas fee is charged.

The StateDB also handles EIP-2930 access lists, refunds, transient storage and logs.

### Consensus Engine

The application talks to CometBFT through ABCI. CometBFT orders transactions and finalizes blocks; the EVM module
executes them in `FinalizeBlock` like any other message. Validators are the Cosmos SDK staking set, not miners.

### Transaction Logs

Each Ethereum transaction returns its logs in `MsgEthereumTxResponse`. The JSON-RPC server builds receipts and
`eth_getLogs` results from these responses.

### Block Bloom

The module adds the bloom filter of every transaction's logs to the block bloom, kept in the object store during the
block and emitted in EndBlock as a `block_bloom` event. JSON-RPC uses it for `logsBloom` and log filtering.

### Precompiles

Static precompiles are listed in `active_static_precompiles` and must be in that list to be callable. SteemVM
activates:

| Address | Precompile |
| --- | --- |
| `0x…0100` | P256VERIFY (secp256r1). From v0.0.9 this is go-ethereum's Osaka precompile |
| `0x…0400` | bech32 (`steem1…` ↔ `0x…`) |
| `0x…0800` | staking (create/edit validator must pass the Steem identity gate) |
| `0x…0801` | distribution |
| `0x…0802` | ICS-20 (IBC transfer) |
| `0x…0804` | bank |
| `0x…0805` | gov |
| `0x…0806` | slashing |
| `0x…0807` | ICS-02 (IBC client) |
| `0x…0900` | steembridge (SteemVM) |
| `0x…0902` | oracledata (SteemVM, read-only prices) |

Ethereum's own precompiles (`ecrecover`, `sha256`, `modexp`, …) are always available and are not in the list. The
SBD ERC-20 at `0x…0901` is a *dynamic* precompile managed by the [erc20](erc20.md) module.

SteemVM replaces cosmos/evm's staking precompile with an identity-gated version (`app/stakinggate`), so that
`createValidator` and `editValidator` from the EVM obey the same Steem-identity rule as Cosmos transactions.

### Access control

`access_control` decides who may create and who may call contracts. Each operation is
`ACCESS_TYPE_PERMISSIONLESS` (anyone, minus an optional block list), `ACCESS_TYPE_RESTRICTED` (no one) or
`ACCESS_TYPE_PERMISSIONED` (only an allow list). Both are **permissionless** on SteemVM, with empty lists.

## State

### State Objects

The module's persistent store:

| Description | Key | Value |
| --- | --- | --- |
| Code | `0x01` + code hash | Contract bytecode |
| Storage | `0x02` + address + slot | Storage value |
| Params | `0x03` | `Params` |
| Code hash | `0x04` + address | Code hash of a contract account |
| EVM coin info | `0x05` | `asteem`, 18 decimals |

An object store, reset every block, keeps the block bloom, the block's gas used and, per transaction, the sender
that the ante handler verified.

### Keeper

The keeper gives access to the EVM state and parameters and runs the state transition (`ApplyTransaction`). It also
holds the registered static precompiles and the hooks. cosmos/evm v0.7.x removed the chain configuration from the
parameters: it is built at startup from the EVM chain ID (`81630`) with `DefaultChainConfig`.

### Genesis State

```protobuf
message GenesisState {
  repeated GenesisAccount accounts = 1; // accounts with code and storage
  Params params = 2;
  repeated Preinstall preinstalls = 3;  // contracts to deploy at genesis
}
```

The mainnet genesis has no genesis accounts and no preinstalls.

## State Transitions

### Client-Side

A client (MetaMask, ethers.js, `steemvmd tx evm`) builds an Ethereum transaction, signs it with EIP-155 replay
protection for chain ID `81630`, RLP-encodes it and sends it with `eth_sendRawTransaction`. The node wraps the raw
transaction in a `MsgEthereumTx` inside a Cosmos transaction with the `ExtensionOptionsEthereumTx` extension and
gossips it.

Unprotected (pre-EIP-155) transactions are refused by default: `allow-unprotected-txs = false` in each node's
`app.toml`.

### Server-Side

1. **Ante handler.** Cosmos transactions that carry a `MsgEthereumTx` go to cosmos/evm's EVM ante handler (SteemVM
   sends every other transaction through its own Cosmos ante chain). It checks the signature and chain ID, the nonce,
   the gas limit against the intrinsic gas and the per-transaction cap, the fee cap against the base fee, and that
   the sender can pay; then it deducts the maximum fee and increments the nonce. It records the verified sender.
2. **Execution.** The message server runs the transaction in the EVM against the StateDB. From cosmos/evm v0.7.5 a
   `MsgEthereumTx` executes only if the ante handler verified it for the same sender in the same transaction, so it
   can't be smuggled in through `authz` `MsgExec`, a governance proposal or ICA.
3. **Refund.** Unused gas is refunded, but the gas charged is never below `gas_limit × min_gas_multiplier`
   (0.5, a fee market parameter).
4. **Commit.** On success the state changes are written; on failure (revert, out of gas) they are discarded, the
   receipt records the failure, and the fee is still paid.

## Transactions

### `MsgEthereumTx`

```protobuf
message MsgEthereumTx {
  bytes from = 5; // sender address (the verified signer)
  bytes raw = 6;  // the RLP-encoded, signed Ethereum transaction
}
```

The message carries the transaction exactly as Ethereum encodes it. Supported transaction types are go-ethereum's:

| Type | Name |
| --- | --- |
| `0x00` | Legacy (EIP-155) |
| `0x01` | Access list (EIP-2930) |
| `0x02` | Dynamic fee (EIP-1559) |
| `0x04` | Set code (EIP-7702), which needs at least one authorization |

The response holds the Ethereum transaction hash, the logs, the return data, any VM error and the gas used.

`steemvmd tx evm raw TX_HEX` broadcasts an already-signed raw transaction, and `steemvmd tx evm send` builds and
signs a simple value transfer from a key in the keyring.

### `MsgUpdateParams`

Replaces the module parameters. The signer must be the gov module account, so it is sent in a governance proposal.
All parameters must be supplied.

### `MsgRegisterPreinstalls`

Deploys predefined contracts at fixed addresses. Gov module account only.

## ABCI

### InitGenesis

Sets the parameters, creates genesis accounts with their code and storage, and deploys preinstalls.

### PreBlock

Loads the EVM coin information and chain configuration into the process (`HydrateGlobals`) before the block runs.

### BeginBlock

Emits the base fee from the fee market as an `evm_fee_market` event, and records the block hash in the EIP-2935
history storage contract if that contract exists (keeping `history_serve_window` blocks). The mainnet genesis
deploys no preinstalls, and no contract exists at the EIP-2935 address, so on SteemVM this step does nothing.

### EndBlock

Collects the bloom filters of the block's transactions and emits the block bloom.

## Hooks

The keeper can call `PostTxProcessing` hooks after each successful Ethereum transaction, with the sender, the message
and the receipt. A hook error reverts the transaction.

```go
type EvmHooks interface {
    PostTxProcessing(ctx sdk.Context, sender common.Address, msg core.Message, receipt *ethtypes.Receipt) error
}
```

SteemVM registers no EVM hooks: the bridge and the oracle reach the EVM through precompiles instead.

## Events

### MsgEthereumTx

| Type | Attribute Key | Attribute Value |
| --- | --- | --- |
| `ethereum_tx` | `amount` | `{value}` |
| `ethereum_tx` | `ethereumTxHash` | `{hexHash}` |
| `ethereum_tx` | `txGasUsed` | `{gasUsed}` |
| `ethereum_tx` | `txHash` | `{cometTxHash}` |
| `ethereum_tx` | `recipient` | `{hexAddress}` (not for contract creation) |
| `ethereum_tx` | `ethereumTxFailed` | `{vmError}` (failed transactions only) |
| `message` | `module` | `evm` |
| `message` | `sender` | `{hexAddress}` |
| `message` | `txType` | `{type}` |

### ABCI

| Type | Attribute Key | Attribute Value |
| --- | --- | --- |
| `evm_fee_market` | `base_fee` | `{baseFee}` |
| `block_bloom` | `bloom` | `{bloom}` |

## Parameters

| Key | Type | Mainnet value |
| --- | --- | --- |
| `evm_denom` | string | `asteem` |
| `extended_denom_options.extended_denom` | string | `asteem` |
| `extra_eips` | []int64 | `[]` |
| `evm_channels` | []string | `[]` |
| `access_control.create` | AccessControlType | `ACCESS_TYPE_PERMISSIONLESS`, empty list |
| `access_control.call` | AccessControlType | `ACCESS_TYPE_PERMISSIONLESS`, empty list |
| `active_static_precompiles` | []string | the eleven addresses in [Precompiles](#precompiles) |
| `history_serve_window` | uint64 | `8192` |

Live values: `steemvmd q evm params` or
[`https://api.steemvmscan.com/cosmos/evm/vm/v1/params`](https://api.steemvmscan.com/cosmos/evm/vm/v1/params).

### EVM denom

`evm_denom` is the bank denomination the EVM uses as its native token: `asteem`. It has 18 decimals, the same as
ether, so 1 STEEM in the EVM is `10^18` wei and no conversion is needed (`extended_denom` is also `asteem`).

### Extra EIPs

`extra_eips` activates EIPs that are not part of the active hardforks. SteemVM sets none.

### EVM channels

`evm_channels` lists IBC channels that lead to other EVM chains. Empty: SteemVM has no IBC channels yet.

### History serve window

`history_serve_window` is how many block hashes the EIP-2935 history contract keeps (the EIP-2935 default, 8192).

### Chain Config

The chain configuration says which Ethereum hardforks are active. It is not a parameter: cosmos/evm builds it at
startup from the EVM chain ID. Query it with `steemvmd q evm config` or
[`/cosmos/evm/vm/v1/config`](https://api.steemvmscan.com/cosmos/evm/vm/v1/config).

| Fork | Activation |
| --- | --- |
| Homestead … Gray Glacier, Merge netsplit | block `0` |
| Shanghai, Cancun, Prague | time `0` (from genesis) |
| Osaka | active from v0.0.9 (`osaka_time` 0 in cosmos/evm v0.7.5) |
| Verkle | not scheduled |

`chain_id` is `81630`, `denom` `asteem`, `decimals` 18.

#### Osaka (v0.0.9)

The binary of v0.0.9 activates the Osaka hardfork from its upgrade height. For contracts this means:

- a per-transaction gas cap of `16,777,216` (2^24, EIP-7825), enforced the way upstream cosmos/evm v0.7.5 does:
  the EVM mempool refuses a transaction with a higher gas limit (`mempool/txpool/validation.go`) and
  `eth_estimateGas` never returns more (`x/vm/keeper/grpc_query.go`). Block execution does not re-check it,
  because cosmos/evm runs its own state transition rather than go-ethereum's, so it is a node policy rather
  than a consensus rule. SteemVM keeps this behaviour unchanged;
- the `CLZ` (count leading zeros) opcode;
- bounds and new pricing for the `MODEXP` precompile;
- `P256VERIFY` at `0x…0100` as go-ethereum's precompile, replacing cosmos/evm's earlier p256 precompile at the same
  address (it stays in `active_static_precompiles`).

The block gas limit stays unlimited (`max_gas = -1`).

## Client

### CLI

Find below a list of `steemvmd` commands added with the `x/vm` module. You can obtain the full list by using the
`steemvmd q evm -h` and `steemvmd tx evm -h` commands.

#### Queries

| Command | Description |
| --- | --- |
| `steemvmd q evm account ADDRESS` | Balance, code hash and nonce of an account |
| `steemvmd q evm code ADDRESS` | Contract bytecode |
| `steemvmd q evm storage ADDRESS KEY` | A storage slot |
| `steemvmd q evm params` | Module parameters |
| `steemvmd q evm config` | Chain configuration |
| `steemvmd q evm 0x-to-bech32 [0x-address]` | Convert an address to `steem1…` |
| `steemvmd q evm bech32-to-0x [bech32-address]` | Convert an address to `0x…` |
| `steemvmd q evm balance-bank [address] [denom]` | Bank balance of an address |
| `steemvmd q evm balance-erc20 [address] [erc20-address]` | ERC-20 balance of an address |

```bash
# Example
steemvmd q evm code 0x0000000000000000000000000000000000000901
```

#### Transactions

| Command | Description |
| --- | --- |
| `steemvmd tx evm raw TX_HEX` | Broadcast a signed raw Ethereum transaction |
| `steemvmd tx evm send [from_key_or_address] [to_address] [amount]` | Send STEEM as an Ethereum transaction |

### JSON-RPC

See [Ethereum JSON-RPC](/develop/api/ethereum-json-rpc) for the supported methods.

### gRPC and REST

| Query | REST endpoint |
| --- | --- |
| `Account` | `/cosmos/evm/vm/v1/account/{address}` |
| `CosmosAccount` | `/cosmos/evm/vm/v1/cosmos_account/{address}` |
| `ValidatorAccount` | `/cosmos/evm/vm/v1/validator_account/{cons_address}` |
| `Balance` | `/cosmos/evm/vm/v1/balances/{address}` |
| `Storage` | `/cosmos/evm/vm/v1/storage/{address}/{key}` |
| `Code` | `/cosmos/evm/vm/v1/codes/{address}` |
| `Params` | `/cosmos/evm/vm/v1/params` |
| `EthCall` | `/cosmos/evm/vm/v1/eth_call` |
| `EstimateGas` | `/cosmos/evm/vm/v1/estimate_gas` |
| `TraceTx` | `/cosmos/evm/vm/v1/trace_tx` |
| `TraceBlock` | `/cosmos/evm/vm/v1/trace_block` |
| `TraceCall` | `/cosmos/evm/vm/v1/trace_call` |
| `BaseFee` | `/cosmos/evm/vm/v1/base_fee` |
| `Config` | `/cosmos/evm/vm/v1/config` |
| `GlobalMinGasPrice` | `/cosmos/evm/vm/v1/min_gas_price` |

All are in the `cosmos.evm.vm.v1.Query` gRPC service. The `cosmos.evm.vm.v1.Msg` service has `EthereumTx`,
`UpdateParams` and `RegisterPreinstalls`.
