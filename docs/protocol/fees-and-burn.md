---
sidebar_position: 4
---

# Fees, burn and supply

This page follows every STEEM that enters, moves around and leaves SteemVM: where transaction fees and bridge fees go,
what is burned, and how the `asteem` supply relates to what the gateway `@svm.bank` holds on Steem. Every number here
is a mainnet value from the chain code or genesis; the source files are linked.

## Supply: no inflation

SteemVM mints STEEM in only two situations, both in the [`steembridge`](modules/steembridge.md) module:

- a **deposit** reaches the 2/3 attestation threshold: the gross amount bridged in is minted (and a name registration
  credits its transfer amount the same way);
- an unpaid **withdrawal** is refunded after `withdrawal_timeout_blocks`: the net amount is minted back to the sender.

x/mint is wired but all its rates are zero (`inflation_min`, `inflation_max` and `inflation_rate_change` are `0`), so
it mints nothing. The genesis supply, 414 STEEM, was funded on Steem before launch and is counted as bridged in
(`total_minted_asteem` in the `steembridge` genesis).

Bridged SBD (`asbd`) follows the same rules, with its own totals.

## Transaction fees

| | Ethereum transactions | Cosmos transactions |
| --- | --- | --- |
| Price | EIP-1559 base fee (1 gwei floor) plus tip | at least `min_gas_price` (1 gwei) per gas |
| Charged in | `asteem` | `asteem` |
| Ante handler | cosmos/evm's EVM ante handler | SteemVM's [Cosmos ante chain](modules/ante.md) |
| Exempt | never | validator attestations and name confirmations, within caps |

The base fee stays at 1 gwei because the block gas limit is unlimited (`max_gas = -1`) and the feemarket's
`min_gas_price` is 1 gwei (`app.EVMGasFloor`). Unlike on Ethereum, the base fee is **not** burned by the EVM: the whole
fee goes to the `fee_collector` module account. See [Gas and fees](concepts/gas-and-fees.md) and
[feemarket](modules/feemarket.md).

### The fee split

At the start of every block, `SplitFees`
([`x/oracle/bridge/keeper/feesplit.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/x/oracle/bridge/keeper/feesplit.go))
runs before x/distribution and divides the balance of `fee_collector` (the fees of the previous block), for each
denomination:

| Share | Goes to |
| --- | --- |
| 25% | the community pool (x/distribution) |
| 25% | `steemblackhole`, burned at the end of the block |
| ~50% (the rest, including rounding) | stays in `fee_collector`; x/distribution pays it to validators and delegators |

Each 25% share is `amount / 4`, rounded down, so rounding always favours stakers. x/distribution's `community_tax`,
`base_proposer_reward` and `bonus_proposer_reward` are all `0`, so the stakers' half is not taxed or redistributed
again: each validator keeps its commission and the rest goes to its delegators.

## Bridge fee

Deposits and bridge-outs pay `bridge_fee_bps` = 25 (0.25%) of the gross amount, in the bridged asset, rounded down to
a whole millisteem in the user's favour. Name registrations pay none.

| Flow | Gross | Fee | Net |
| --- | --- | --- | --- |
| Deposit of 100.000 STEEM | 100.000 STEEM minted | 0.250 STEEM to `bridge_reward` | 99.750 STEEM to the depositor |
| Deposit of 1.000 SBD | 1.000 SBD minted | 0.002 SBD | 0.998 SBD |
| Bridge-out of 10.000 STEEM | 10.000 STEEM from the sender | 0.025 STEEM to `bridge_reward` | 9.975 STEEM burned on SteemVM and paid on Steem |

The bridge fee collects in the `bridge_reward` module account. `SplitFees` then moves the whole `bridge_reward`
balance into `fee_collector` **after** the split, so bridge fees are paid **100% to stakers**: none goes to the
community pool or the burn. A bridge-out also pays an ordinary transaction fee, which is split as above. A refund
returns the net amount only; the bridge fee is kept.

## Burns

| Burn | Where | What |
| --- | --- | --- |
| `steemblackhole` sweep | `steembridge` EndBlock, `SweepBlackHole` ([`blackhole.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/x/oracle/bridge/keeper/blackhole.go)) | Bridge-out net amounts, the 25% fee-split share, everything sent to the burn address `0x…dEaD` (from v0.0.9) |
| Slashing | x/staking | Stake slashed for downtime (1%), double signing (5%) or oracle duty ([x/oracle](modules/oracle.md)) |
| Governance deposits | x/gov | Deposits of vetoed proposals (`burn_vote_veto` is `true`) and 50% of a cancelled proposal's deposit |

`steemblackhole` is the only burn point of SteemVM's own code: the bridge mints into it and burns from it, and its
whole balance is burned at the end of every block. Deposits mint into it and send out of it within the same
transaction, so the sweep never catches a deposit. The other two burns are standard Cosmos SDK behaviour.

## Burning STEEM yourself

From v0.0.9, send STEEM (or SBD, or any other coin) to the **burn address**:

| Form | Address |
| --- | --- |
| EVM | `0x000000000000000000000000000000000000dEaD` |
| Cosmos | `steem1qqqqqqqqqqqqqqqqqqqqqqqqqqqqph4drjc8dh` |

At the end of the same block, `SweepBlackHole` moves everything the burn address holds into `steemblackhole` and
burns it with the rest of the black hole's balance, emitting `burn_address_swept` with the amount. A plain MetaMask
send, a Keplr or `steemvmd tx bank send`, and a contract's `transfer` all work. Nobody holds a key for the burn address,
and burned coins are gone for good: the total supply falls by the amount.

Don't send to `steemblackhole` itself (`0x7f5448cf11b027ec6d5fbfec84a17e6f3cf1c16e`,
`steem10a2y3nc3kqn7cm2lhlkgfgt7du70rstwm0ul3x`). It is a module account: x/bank blocks it as a recipient, and
cosmos/evm refuses to credit it from the EVM. An EVM transfer to it fails in the block (`is not allowed to receive
funds`), only the fee is charged, and because it fails outside the EVM, `eth_getTransactionReceipt` stays `null`, so
wallets show it as pending forever.

Before v0.0.9 the burn address is an ordinary address: coins sent there stay, unburned, until the upgrade's first
sweep burns them.

## Supply versus backing

`steemvmd q steembridge bridge-statistics` reports, for STEEM:

- `total_minted_asteem`: everything ever bridged in (genesis allocation, deposits gross, refunds, name registrations);
- `total_burned_asteem`: everything ever bridged out (net amounts);
- `net_outstanding`: the difference, which is what `@svm.bank` owes on Steem.

The bank supply of `asteem` is **lower** than `net_outstanding`, because some STEEM is destroyed on SteemVM without
leaving `@svm.bank`: the 25% fee burn, slashing and burned governance deposits. That STEEM stays in `@svm.bank` as
backing nobody can claim, so the gateway is over-collateralised by exactly the amount burned on SteemVM. Bridge fees
are not burned; they are paid to stakers on SteemVM and remain backed.

A bridge-out is refused if it would make the total bridged out of an asset exceed its total bridged in
(`ErrExceedsBridgedAmount`), so the chain can never owe more than `@svm.bank` received.

```bash
steemvmd q steembridge bridge-statistics --node https://rpc.steemvmscan.com:443
steemvmd q bank total-supply-of asteem --node https://rpc.steemvmscan.com:443
```

## Module accounts involved

| Account | Role |
| --- | --- |
| `fee_collector` | Receives transaction fees; split at the next BeginBlock |
| `distribution` | Holds staking rewards and the community pool |
| `bridge_reward` | Holds bridge fees until the next BeginBlock |
| `steemblackhole` | Mint and burn point of the bridge |
| `bonded_tokens_pool`, `not_bonded_tokens_pool` | Staked STEEM; slashing burns from them |
| `gov` | Proposal deposits |

Addresses and permissions are on the [Module accounts](module-accounts.md) page.

## Block timeline

1. **BeginBlock**: x/mint (mints nothing), then `steembridge` `SplitFees` (25% community pool, 25% to
   `steemblackhole`, bridge fees into `fee_collector`), then x/distribution pays out `fee_collector`.
2. **Transactions**: fees are deducted into `fee_collector`; deposits mint, bridge-outs send to `steemblackhole` and
   `bridge_reward`.
3. **EndBlock**: x/staking processes unbondings, the `steembridge` EndBlocker expires deposits and name registrations,
   refunds unpaid withdrawals and burns `steemblackhole`, then `oracledata` tallies prices and `oracle` evaluates the
   slash window.
