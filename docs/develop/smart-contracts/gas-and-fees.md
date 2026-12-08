---
sidebar_position: 2
---

# Gas and Fees

SteemVM uses Ethereum's gas model with an EIP-1559 base fee, provided by cosmos/evm's `feemarket` module. Gas is paid
in STEEM. This page covers what a developer needs to price, estimate and send transactions. For the protocol view,
see [Gas and fees](/protocol/concepts/gas-and-fees) and the [feemarket module](/protocol/modules/feemarket).

## Units

STEEM's base unit on SteemVM is `asteem`, with 18 decimals, so it plays the role of wei: `1 asteem` = 1 wei,
`1 gwei` = `10^9 asteem`, `1 STEEM` = `10^18 asteem`. `ethers.parseEther`, viem's `parseEther` and Foundry's `ether`
unit all work unchanged for STEEM amounts.

## The parameters

| Parameter | Value on mainnet | Effect |
| --- | --- | --- |
| `min_gas_price` (feemarket) | 1 gwei (`1000000000` asteem) | floor for the base fee and for any transaction's gas price |
| `base_fee` (feemarket) | 1 gwei | the current base fee, stored in state |
| `base_fee_change_denominator` | 8 | at most a 12.5% base fee change per block |
| `elasticity_multiplier` | 2 | gas target is half the block gas limit |
| `min_gas_multiplier` | 0.5 | a transaction pays for at least half its gas limit |
| block `max_gas` (consensus) | `-1`, no limit | blocks are never "full" in gas terms |
| `minimum-gas-prices` (each node's `app.toml`) | `1000000000asteem` in the shipped template | a node's own floor for accepting Cosmos transactions |

Read the live values with `curl https://api.steemvmscan.com/cosmos/evm/feemarket/v1/params` and
`curl https://api.steemvmscan.com/cosmos/evm/feemarket/v1/base_fee`, or `steemvmd query feemarket params`.

### Why the base fee stays at 1 gwei

The base fee moves toward the gas target, which is the block gas limit divided by `elasticity_multiplier`. Because
`max_gas` is `-1`, cosmos/evm computes the target from the largest possible limit, so a block can never be above
target: the base fee can only fall, and `min_gas_price` holds it at 1 gwei. In practice the base fee is always
1 gwei. `eth_getBlockByNumber` reports `gasLimit` `0xffffffff` for every block.

## Pricing a transaction

| JSON-RPC method | Returns on mainnet | Where it comes from |
| --- | --- | --- |
| `eth_gasPrice` | 1.125 gwei | base fee + suggested tip |
| `eth_maxPriorityFeePerGas` | 0.125 gwei | `base_fee × (elasticity_multiplier − 1) / base_fee_change_denominator` |
| `baseFeePerGas` in a block | 1 gwei | the feemarket base fee |

Wallets that follow these suggestions pay an effective gas price of about 1.125 gwei. Any price of at least 1 gwei
is accepted: an EIP-1559 transaction with `maxFeePerGas` = `maxPriorityFeePerGas` = 1 gwei, or a legacy transaction
with `gasPrice` 1 gwei, is valid. Because blocks have no gas limit, a higher tip rarely changes when a transaction is
included. A transaction priced below 1 gwei is rejected.

At 1.125 gwei:

| Operation | Gas | Cost |
| --- | --- | --- |
| STEEM transfer | 21,000 | 0.0000236 STEEM |
| `bridgeOut` through the precompile (measured on mainnet) | about 90,000 | about 0.0001 STEEM |
| `confirmName` through the precompile (measured on mainnet) | about 70,000 | about 0.00008 STEEM |
| 1,000,000 gas of contract execution | 1,000,000 | 0.001125 STEEM |

## Estimating gas

Use `eth_estimateGas` (Hardhat, Foundry, ethers and viem do this by default) and keep the limit close to the
estimate, for two reasons:

- **At least half the limit is charged.** With `min_gas_multiplier` 0.5, the gas charged is
  `max(gasUsed, gasLimit × 0.5)`. A transfer sent with a 1,000,000 gas limit pays for 500,000 gas, not 21,000.
  Hard-coded generous limits cost real STEEM here, unlike on Ethereum.
- **Per-transaction cap.** From the v0.0.9 upgrade the Osaka rules apply, including
  [EIP-7825](https://eips.ethereum.org/EIPS/eip-7825): a node's EVM mempool refuses an Ethereum transaction whose gas
  limit is above 16,777,216 (2^24), and `eth_estimateGas` never returns more. Split very large deployments (for
  example into libraries or a factory) and batch operations to stay under it. It is good practice before the upgrade
  too, so a transaction works on both sides of it.

Nodes also cap the gas of `eth_call` and `eth_estimateGas` at `gas-cap` (25,000,000 in the shipped `app.toml`).

## Where fees go

All transaction fees go to the `fee_collector` module account. At the start of the next block, SteemVM's fee split
(`SplitFees` in `x/oracle/bridge/keeper/feesplit.go`) divides them:

| Share | Destination |
| --- | --- |
| 50% | stakers (validators and delegators, through `x/distribution`) |
| 25% | the community pool |
| 25% | burned (sent to the `steemblackhole` module account, which is emptied every block) |

Bridge fees (0.25% of deposits and bridge-outs) are kept out of that split and go 100% to stakers. There is no
inflation (the mint module's inflation parameters are zero).

## Cosmos transactions

Cosmos transactions (`steemvmd tx …`, Keplr) are priced in the same unit. Pass `--gas-prices 1000000000asteem` (or
`--fees`) and preferably `--gas auto --gas-adjustment 1.5`. A few messages ride free:

- `steemvmd tx steembridge confirm-name`, for the confirming address (capped per address per block);
- validators' bridge attestations (`MsgAttestDeposit`, `MsgSubmitNameRegistration`, `MsgAttestWithdrawalPayout`),
  capped at 100 per validator per block.

Everything else, including `bridge-out` and the validators' price-feed votes, pays normal fees. The EVM path of
`confirmName` is not fee-exempt.
