---
sidebar_position: 4
---

# Gas and Fees

Users pay a fee to submit transactions on SteemVM.
Fees are handled differently on Ethereum and on Cosmos chains,
so this page explains how SteemVM charges for both kinds of transactions,
what the fees cost in practice, and where the fees go.

## Prerequisite Readings

- [Cosmos SDK Gas](https://docs.cosmos.network/sdk/v0.53/learn/beginner/gas-fees)
- [Ethereum Gas](https://ethereum.org/en/developers/docs/gas/)

## SteemVM fees at a glance

| | |
| :-- | :-- |
| Gas price floor | **1 gwei** = `1000000000asteem` per unit of gas (feemarket `min_gas_price`) |
| EVM base fee | 1 gwei. Block gas is unlimited (`max_gas = -1`), so the base fee stays at the floor |
| Simple STEEM transfer (21,000 gas) | 21,000 × 1 gwei = 0.000021 STEEM |
| Where fees go | 50% to validators and delegators, 25% to the community pool, 25% burned |
| Bridge fee | 0.25% of deposits and bridge-outs, paid 100% to validators and delegators |
| Fee-exempt | validator bridge attestations and name confirmations (within per-block caps) |

## Basics

### Why do Transactions Need Fees?

If anyone could submit transactions at no cost, a handful of actors could flood the network
with transactions and stop it from working.

The solution is "gas", a resource consumed throughout transaction execution.
A small amount of gas is spent on each step of execution, which charges for the use of the validators' resources
and stops anyone from halting the network at will.

### What is Gas?

Gas is a unit that measures how much computational work a transaction needs.
Complex, multi-step transactions, such as a contract call that touches many storage slots,
need more gas than simple ones, such as sending tokens to another address.
When referring to a transaction, "gas" is the total quantity of gas it needs, for example 21,000 units for a
plain STEEM transfer from MetaMask.

### How is Gas Calculated?

In general, there's no way to know exactly how much gas a transaction will use without running it.
On the Cosmos side this is done by [simulating the transaction](https://docs.cosmos.network/sdk/v0.53/user/run-node/txs#simulating-a-transaction)
(`--gas auto` in the CLI). On the EVM side, each opcode has a
[gas cost](https://ethereum.org/en/developers/docs/evm/opcodes/), and wallets estimate a transaction with
`eth_estimateGas`.

### How does Gas Relate to Fees?

Gas measures the work. Fees are the tokens you actually spend for it:

```markdown
Total Fees = Gas * Gas Price (the price per unit of gas)
```

On SteemVM the gas price is in `asteem` (10^-18 STEEM), just as Ethereum's is in wei.
1 gwei is `1000000000asteem`.

### How are Fees Handled on Cosmos?

In a Cosmos transaction, you specify:

1. A gas limit (`GasWanted`), the most gas the transaction may use
2. Either the `Fees` themselves or a `GasPrice` from which the fees are calculated

The fee is charged in full before execution. If the gas limit turns out to be too low, the transaction fails and its
changes are rolled back, but the fee is not refunded. Unused gas is not refunded either: you pay for the whole limit.

### How are Fees Handled on Ethereum?

With [EIP-1559](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1559.md), the gas price is split into a
`BaseFee`, set by the protocol from how full recent blocks were, and a `PriorityFee` (tip) chosen by the user.
Users set `max_fee_per_gas` and `max_priority_fee_per_gas`, plus a gas limit, and unused gas is refunded.

```markdown
Gas Price = Base Fee + Priority Fee
```

## Implementation

### How are Gas and Fees Handled on SteemVM?

SteemVM is a Cosmos SDK chain whose EVM is a module ([cosmos/evm](https://github.com/cosmos/evm)).
Every Ethereum transaction travels inside a Cosmos transaction, so both kinds of transactions pay fees in the same
token, `asteem`, into the same `fee_collector` module account. The differences are in how the fee is checked:

1. **Fee market (EIP-1559)**

    The `feemarket` module computes a base fee for EVM transactions. On SteemVM its parameters are:

    | Parameter | Value |
    | :-- | :-- |
    | `base_fee` | `1000000000` (1 gwei) |
    | `min_gas_price` | `1000000000` (1 gwei) |
    | `base_fee_change_denominator` | `8` |
    | `elasticity_multiplier` | `2` |
    | `min_gas_multiplier` | `0.5` |
    | `no_base_fee` | `false` |

    The consensus block gas limit is `-1` (unlimited), so blocks never count as "full" and the base fee stays at the
    1 gwei floor. An EVM transaction's gas price (or `max_fee_per_gas`) must be at least the base fee; anything above
    it is a priority tip. Wallets that ask the node for a price (`eth_gasPrice`) get a value slightly above 1 gwei.

    Unlike on Ethereum, the base fee is **not** burned by the EVM. The whole fee goes to `fee_collector`
    and is then split as described in [Where fees go](#where-fees-go).

2. **Global minimum for Cosmos transactions**

    Cosmos transactions must also pay at least `min_gas_price` per unit of gas. This is a chain-wide rule, checked by
    every node, on top of each node's own `minimum-gas-prices` setting in `app.toml`
    (SteemVM's default is `1000000000asteem`). A Cosmos transaction with a lower fee is rejected:

    ```shell
    raw_log: 'fee not provided. Please use the --fees flag or the --gas-price flag along
      with the --gas flag to estimate the fee. The minimum global fee for this tx is:
      200000000000000asteem: insufficient fee'
    ```

    The gas floor must not rise above 1 gwei: SteemVM's oracle clients pay exactly 1 gwei for their price-feed
    transactions.

3. **EVM gas refunds**

    Unused EVM gas is refunded, with one rule from cosmos/evm: you are charged for at least
    `min_gas_multiplier` (50%) of your gas limit. Setting a gas limit far above what the transaction needs
    therefore costs up to half of that limit. Use `eth_estimateGas` (wallets do this for you).
    Gas refunds earned by clearing storage are capped at 1/5 of the gas used, as on Ethereum (EIP-3529).

4. **Per-transaction gas cap**

    From release v0.0.9 (Osaka hardfork), a single EVM transaction can use at most 16,777,216 gas (EIP-7825).

### Where fees go

At the start of every block, before rewards are distributed, the `steembridge` module splits the transaction fees
collected in the previous block (`SplitFees`,
[`x/oracle/bridge/keeper/feesplit.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/x/oracle/bridge/keeper/feesplit.go)):

* **25%** goes to the **community pool**
* **25%** goes to the `steemblackhole` module account and is **burned** at the end of the block
  ([`blackhole.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/x/oracle/bridge/keeper/blackhole.go))
* the remaining **~50%** stays in `fee_collector` and is distributed to validators and delegators
  (distribution's `community_tax` is 0, so this half is not taxed again)

The same step then moves the accrued **bridge fees** from the `bridge_reward` account into `fee_collector`.
They are not split: 100% goes to validators and delegators.

There is no inflation on SteemVM, so these fees are the only staking rewards. The whole flow, with every burn and how
the supply relates to the STEEM held on Steem, is on the [Fees, burn and supply](../fees-and-burn.md) page.

### The bridge fee

Deposits (bridge in) and bridge-outs pay a 0.25% fee (`bridge_fee_bps = 25`), in the bridged asset.
Amounts on Steem have 3 decimals, and the amount you receive is rounded down to a whole milli-unit
(0.001 STEEM or SBD): for example, a 100.000 STEEM deposit arrives as 99.750 STEEM,
and a 1.000 SBD deposit as 0.998 SBD.
The bridge fee is in addition to the transaction fee of the bridge-out transaction itself.

### Fee-exempt transactions

SteemVM's ante handler
([`app/ante_steembridge.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/ante_steembridge.go))
waives the fee for these Cosmos messages, when every message of the transaction qualifies:

| Message | Who | Cap |
| :-- | :-- | :-- |
| `MsgAttestDeposit`, `MsgAttestWithdrawalPayout`, `MsgSubmitNameRegistration` | a currently bonded validator, and the keeper would accept the attestation | 100 per validator per block (shared) |
| `MsgConfirmName` | the destination address of an actual registration awaiting confirmation | 10 per address per block |

A transaction that doesn't qualify (a message the keeper would reject, the cap is used up, the signer is not bonded)
pays the normal fee, so supply `--gas-prices` anyway. The rules are detailed on the
[ante handler](../modules/ante.md#fee-exemption) page.
Bridge-outs and price-feed votes are never fee-exempt.
Calling `confirmName` through the EVM precompile pays normal gas.

### Detailed Timeline

1. Nodes run `BeginBlock` for a new block:
    * The `steembridge` module splits the fees collected in the previous block and moves the bridge fees
      (see above).
    * The distribution module distributes what is left in `fee_collector` to validators and delegators.
    * The fee market module computes the base fee for this block.
2. For each transaction in the block, nodes run the ante handler for its type:
    * Ethereum transactions go to cosmos/evm's Ethereum ante handler, which checks the signature and the fee against
      the base fee, deducts the fee for the full gas limit and checks the nonce.
    * Cosmos transactions go to SteemVM's own Cosmos ante chain, which checks the global minimum gas price and
      deducts the fee, unless the transaction is fee-exempt.
3. Nodes execute the transaction. For Ethereum transactions, the leftover gas is refunded as described above.
4. Nodes run `EndBlock`: among other things, the fee market records the block's gas, and `steemblackhole`'s balance
   is burned.

## Detailed Mechanics

### Cosmos `Gas`

In the Cosmos SDK, gas is tracked in the transaction's `GasMeter` (reset for every transaction) and the block's
`BlockGasMeter`, which enforces the consensus block gas limit (unlimited on SteemVM).
Cosmos gas is charged per store read and write and per byte, so the same interaction costs more with larger values.

### Matching EVM Gas consumption

To stay compatible with Ethereum tooling, EVM gas consumption must match Ethereum's.
The EVM uses a [gas table](https://github.com/ethereum/go-ethereum/blob/master/params/protocol_params.go) per opcode,
whereas the Cosmos SDK charges per store access. For Ethereum transactions, cosmos/evm ignores the SDK's gas
accounting and sets the gas used to the value computed by the EVM (adjusted for refunds and the minimum
gas multiplier above).

### Zero-Fee Transactions

On SteemVM, ordinary transactions cannot have zero fees: Cosmos transactions must pay at least the 1 gwei global
minimum, and EVM transactions at least the base fee. The only zero-fee transactions are the
[fee-exempt](#fee-exempt-transactions) validator attestations and name confirmations.

### Gas Estimation

For EVM transactions, use the JSON-RPC method `eth_estimateGas`. The node runs the transaction against the current
state, using a binary search to find the smallest gas limit with which it succeeds, without saving any change.
For Cosmos transactions, simulate them (`--gas auto` in the CLI).

## Dealing with gas and fees with the SteemVM CLI

When broadcasting a transaction with `steemvmd`, there are three fee-related flags:

- `--fees`: the fee to pay, e.g. `--fees 200000000000000asteem`.
- `--gas`: the gas limit; the default is `200000`, and `auto` simulates the transaction to estimate it.
- `--gas-prices`: the price per unit of gas, e.g. `--gas-prices 1000000000asteem`; the fee is gas limit × gas price.

Useful combinations:

- `--gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem`: estimate the gas, add 50% headroom,
  and pay 1 gwei per unit. This is what SteemVM's own guides and scripts use.
- `--gas <int> --gas-prices 1000000000asteem`: a fixed gas limit at 1 gwei.
- `--fees <amount>asteem`: a fixed fee with the default gas limit (200000).

The `--gas-adjustment` multiplier only applies to `--gas auto` (its default is `1`). If an estimate falls short,
retry with a higher adjustment. You cannot combine `--gas-prices` and `--fees`.

If the gas or fee is too low, the CLI returns the reason, for example:

```shell
raw_log: 'out of gas in location: ...; gasWanted: 200000, gasUsed: 263940.
  Please retry with a gas (--gas flag) amount higher than gasUsed: out of gas'
```
