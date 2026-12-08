# `feemarket`

## Abstract

This document specifies the `feemarket` module of [cosmos/evm](https://github.com/cosmos/evm) (v0.7.5) as SteemVM
uses it. The module sets a global, per-block price for gas: the EIP-1559 **base fee**, bounded below by a
**minimum gas price**.

On SteemVM the minimum gas price is 1 gwei (`1000000000asteem` per unit of gas). Because the block gas limit is
unlimited, the base fee never rises above that floor, so in practice every transaction pays 1 gwei per gas plus any
tip it offers.

## Contents

1. **[Concepts](#concepts)**
2. **[State](#state)**
3. **[Begin Block](#begin-block)**
4. **[End Block](#end-block)**
5. **[Events](#events)**
6. **[Parameters](#parameters)**
7. **[Client](#client)**
8. **[AnteHandlers](#antehandlers)**

## Concepts

### EIP-1559: Fee Market

[EIP-1559](https://eips.ethereum.org/EIPS/eip-1559) replaces first-price gas auctions with a protocol-set base fee
that moves with demand. Each block has a gas *target* (the block gas limit divided by `elasticity_multiplier`). If
the previous block used more gas than the target, the base fee goes up; if it used less, the base fee goes down. The
change per block is at most `1 / base_fee_change_denominator` (12.5% with the denominator 8).

A transaction offers a `maxFeePerGas` (fee cap) and a `maxPriorityFeePerGas` (tip cap). It must offer at least the
current base fee.

### Base Fee

The base fee is computed once per block, in BeginBlock, from the parent block's gas and the parent base fee, and is
then the same for every transaction in the block. Unlike Ethereum, the base fee is not burned by the EVM: all fees go
to the fee collector, and SteemVM's [fee split](./steembridge.md#fee-split-and-burn) burns 25% of them.

### Priority Tip

A transaction can pay a tip on top of the base fee, up to its `maxPriorityFeePerGas`. The tip also sets the
transaction's priority in the mempool.

### Effective Gas price

For EIP-1559 transactions, the price paid per gas is

```text
effectiveGasPrice = min(baseFee + maxPriorityFeePerGas, maxFeePerGas)
```

Legacy and EIP-2930 transactions pay their `gasPrice`, which must be at least the base fee.

### Minimum gas price

`min_gas_price` is a global floor that the base fee can never fall below, and the minimum price Cosmos transactions
must pay. SteemVM sets it, and the starting `base_fee`, to 1 gwei at genesis (`app.EVMGasFloor`).

The floor exists because of SteemVM's block gas limit. The consensus parameter `block.max_gas` is `-1` (unlimited),
so the gas target is effectively unreachable and the base fee would drop by 12.5% every block until it reached zero.
EVM transactions would then pay no fees, and the fee-split burn would burn nothing. With the floor, the base fee
stays at 1 gwei. The floor is deliberately equal to what the validators' oracle clients pay for their price-feed
transactions.

### Local vs. Global Minimum Gas Prices

There are two minimums:

- **global**: the `min_gas_price` parameter of this module, enforced by every node in consensus, for both Cosmos and
  Ethereum transactions;
- **local**: `minimum-gas-prices` in a node's `app.toml` (`1000000000asteem` in the SteemVM template), checked by
  that node only, when a Cosmos transaction enters its mempool.

Ethereum transactions are priced by the fee market alone: once London is active, cosmos/evm doesn't apply the
local `minimum-gas-prices` to them.

Validator bridge attestations and name confirmations are exempt from fees (within a per-block cap), see
[x/oracle/bridge](./steembridge.md#fee-exemption).

## State

The module stores its parameters, which include the current `base_fee`, and the gas wanted by the last block.

| Description | Type | Key |
| --- | --- | --- |
| Params, including the current base fee | `Params` | module params store |
| Block gas wanted of the last block | `uint64` | `BlockGasWanted` |

The genesis state holds `params` and `block_gas`.

## Begin Block

At the start of each block the module calculates the base fee and stores it in the parameters:

1. If `no_base_fee` is `true` or the height is below `enable_height`, nothing is calculated.
2. At `enable_height`, the base fee is the `base_fee` parameter.
3. Otherwise, the base fee is derived from the parent base fee and the parent block's gas wanted, as in
   go-ethereum's EIP-1559 code, and is never set below `min_gas_price`.

With `block.max_gas = -1`, the gas limit used for the target is the maximum `uint64`, so on SteemVM the result is
always `min_gas_price`.

The `evm` module then emits the same base fee in its own BeginBlock.

## End Block

At the end of each block the module stores the block's gas wanted for the next base fee calculation:

```text
blockGasWanted = max(gasWanted × min_gas_multiplier, gasUsed)
```

`min_gas_multiplier` stops transactions from inflating the next base fee with a large gas limit they don't use.

## Events

| Type | Attribute Key | Attribute Value | When |
| --- | --- | --- | --- |
| `fee_market` | `base_fee` | `{baseFee}` | BeginBlock |
| `block_gas` | `height` | `{blockHeight}` | EndBlock |
| `block_gas` | `amount` | `{blockGasWanted}` | EndBlock |

## Parameters

| Key | Type | Mainnet value |
| --- | --- | --- |
| `no_base_fee` | bool | `false` |
| `base_fee_change_denominator` | uint32 | `8` |
| `elasticity_multiplier` | uint32 | `2` |
| `enable_height` | int64 | `0` |
| `base_fee` | sdk.Dec | `1000000000` (1 gwei) |
| `min_gas_price` | sdk.Dec | `1000000000` (1 gwei) |
| `min_gas_multiplier` | sdk.Dec | `0.5` |

Live values: `steemvmd q feemarket params` or
[`https://api.steemvmscan.com/cosmos/evm/feemarket/v1/params`](https://api.steemvmscan.com/cosmos/evm/feemarket/v1/params).
Parameters change only by governance (`/cosmos.evm.feemarket.v1.MsgUpdateParams`, with the gov module as
authority); the whole parameter set is replaced, so include every field.

:::warning
Don't raise `min_gas_price` above 1 gwei. The validators' oracle clients pay exactly 1 gwei for their price-feed
transactions; a higher floor would reject them and get validators slashed for missed duty.
:::

## Client

### CLI

Find below a list of `steemvmd` commands added with the `x/feemarket` module. You can obtain the full list by using
the `steemvmd q feemarket -h` command. The module has no transaction commands.

#### Queries

##### Base Fee

```bash
steemvmd q feemarket base-fee
```

Example output:

```bash
base_fee: "1000000000.000000000000000000"
```

##### Block Gas

```bash
steemvmd q feemarket block-gas
```

Example output:

```bash
gas: "0"
```

##### Params

```bash
steemvmd q feemarket params
```

### gRPC and REST

| Query | REST endpoint |
| --- | --- |
| `cosmos.evm.feemarket.v1.Query/Params` | `/cosmos/evm/feemarket/v1/params` |
| `cosmos.evm.feemarket.v1.Query/BaseFee` | `/cosmos/evm/feemarket/v1/base_fee` |
| `cosmos.evm.feemarket.v1.Query/BlockGas` | `/cosmos/evm/feemarket/v1/block_gas` |

The EVM JSON-RPC methods `eth_gasPrice`, `eth_maxPriorityFeePerGas` and `eth_feeHistory` read the same data.

## AnteHandlers

The fee market is enforced in the ante handler:

- **Cosmos transactions** go through SteemVM's own Cosmos ante chain (`app/ante_steembridge.go`, a fork of
  cosmos/evm's). Its `MinGasPriceDecorator` rejects a transaction whose fee is below `min_gas_price × gas`. The
  fee deduction uses the Cosmos SDK's default fee checker, not cosmos/evm's dynamic one (see
  [Ante handler](ante.md#fees)). Qualifying validator attestations and name confirmations skip
  these fee steps.
- **Ethereum transactions** go through cosmos/evm's EVM ante handler, which checks that the fee cap covers the base
  fee and that the sender can pay the full gas cost, then deducts the fee.
