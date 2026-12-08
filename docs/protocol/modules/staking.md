# Staking and slashing

## Abstract

SteemVM's Proof-of-Stake layer is the standard Cosmos SDK (v0.54.5) `staking`, `slashing`, `distribution`, `mint` and
`evidence` modules, with three SteemVM-specific changes:

- a **validator identity gate** wrapped around x/staking's message server (`app/stakinggate`): a validator's moniker
  must be a Steem username linked to the operator through [SvmNS](svmns.md);
- a second slashing engine, [`x/oracle`](oracle.md), that slashes and jails validators who neglect their oracle
  duties (price feed and bridge attestations);
- **no inflation**: x/mint is wired but all its rates are zero, so staking rewards come only from fees (see
  [Fees, burn and supply](../fees-and-burn.md)).

The bond denom is `asteem` (STEEM, 18 decimals). Validators sign blocks with `ed25519` consensus keys (the only type
in the consensus parameters); operator and delegator accounts use `eth_secp256k1`.

## Parameters

Values from the mainnet genesis (`Instructions/genesis.json`); no governance proposal has changed them.

### x/staking

| Key | Value | Meaning |
| --- | --- | --- |
| `bond_denom` | `asteem` | Staking token |
| `unbonding_time` | `1814400s` | 21 days |
| `max_validators` | `100` | Size of the active set |
| `max_entries` | `7` | Max unbonding or redelegation entries per pair |
| `historical_entries` | `10000` | Historical headers kept (used by IBC) |
| `min_commission_rate` | `0` | No minimum commission |

### x/slashing (downtime and double signing)

| Key | Value | Meaning |
| --- | --- | --- |
| `signed_blocks_window` | `100` | Blocks in the liveness window (~10 minutes) |
| `min_signed_per_window` | `0.5` | A validator missing more than 50 of the last 100 blocks is jailed |
| `downtime_jail_duration` | `600s` | 10 minutes before it can unjail |
| `slash_fraction_downtime` | `0.01` | 1% slashed for downtime |
| `slash_fraction_double_sign` | `0.05` | 5% slashed for double signing, and the validator is tombstoned (it can never unjail) |

The consensus evidence parameters accept evidence up to `100000` blocks or `172800s` (48 hours) old.

### x/oracle (oracle duties)

| Key | Mainnet today | From the v0.0.9 upgrade |
| --- | --- | --- |
| `slash_window` | `100800` (~7 days) | `14400` (~1 day) |
| `slash_fraction` | `0.001` (0.1%) | `0.01` (1%) |

The other oracle parameters and the scoring rules are on the [oracle](oracle.md#slash-window) page. An oracle jail
has no lock time: the operator can unjail as soon as its oracle client works again.

### x/distribution

| Key | Value | Meaning |
| --- | --- | --- |
| `community_tax` | `0` | The community pool is funded by the fee split instead (25% of transaction fees) |
| `base_proposer_reward`, `bonus_proposer_reward` | `0` | No extra reward for the block proposer |
| `withdraw_addr_enabled` | `true` | Delegators may set a separate reward address |

### x/mint

| Key | Value |
| --- | --- |
| `mint_denom` | `asteem` |
| `inflation_min`, `inflation_max`, `inflation_rate_change` | `0` |
| `goal_bonded` | `0.67` (unused while inflation is zero) |
| `blocks_per_year` | `5259600` |
| `max_supply` | `0` (no cap set) |

The minter's `inflation` and `annual_provisions` are `0`, so x/mint's BeginBlocker mints nothing. Enabling inflation
would need a governance proposal; the bridge's [bridge-out guard](steembridge.md#bridge-out-guards) keeps any such
coins from being bridged out to Steem beyond what was bridged in.

Live values: `steemvmd q staking params`, `steemvmd q slashing params`, `steemvmd q distribution params`,
`steemvmd q mint params`, or the REST routes `/cosmos/staking/v1beta1/params`, `/cosmos/slashing/v1beta1/params`,
`/cosmos/distribution/v1beta1/params` and `/cosmos/mint/v1beta1/params` on `https://api.steemvmscan.com`.

## Validator identity gate

SteemVM has no anonymous validators. Package `app/stakinggate` replaces x/staking's dependency-injection provider
with one that registers x/staking's message server wrapped in a gate:

- `MsgCreateValidator` is rejected unless `description.moniker`, trimmed, is a Steem username with an **active**
  [SvmNS](svmns.md) link to the operator's own account (the operator address and its account address are the same 20
  bytes);
- `MsgEditValidator` that changes the moniker must pass the same check; an edit that leaves the moniker unchanged
  passes;
- every other staking message passes through untouched.

A failed check returns `ErrUnauthorized` with the reason (no active registration, or registered to a different
account). Until the v0.0.9 upgrade, `description.details` must also carry the Steem account's public keys as
`owner=STM…;active=STM…;posting=STM…`; from v0.0.9 `details` is free text. Nothing on chain reads those keys: the
svm.bank multisig uses the Steem account's own on-chain authorities.

Because the gate sits in the message server itself, it holds on every route:

| Route | How it is covered |
| --- | --- |
| Direct Cosmos transaction | The message router only holds the gated server |
| Governance proposal, interchain account | Dispatched through the same router |
| authz `MsgExec` / `MsgGrant` | Refused outright by the [ante handler's authz limiter](ante.md#authz-limits) |
| EVM staking precompile `0x…0800` | Built on the gated server (`stakinggate.NewPrecompile`) |

The gate is skipped when the `steembridge` parameter `name_service_enabled` is off, and for genesis validators
(their gentxs run before the `steembridge` genesis is loaded). Until the gate is bound to the `steembridge` keeper
at startup, every create and edit is refused, so a wiring mistake fails closed.

The staking precompile was switched off on the chain that preceded mainnet until release v0.0.5 added this gate to it;
on mainnet it has been active, gated, since genesis.

## Jailing and unjailing

| Jail cause | Set by | Lock time | Unjail |
| --- | --- | --- | --- |
| Downtime | x/slashing | `downtime_jail_duration` (10 minutes) | `steemvmd tx slashing unjail` after the lock time |
| Oracle duty (`price_duty_floor`, `bridge_duty_floor`, `below_min_valid`) | [x/oracle](oracle.md) at the end of a slash window | none | `steemvmd tx slashing unjail` once the oracle client works |
| Self-delegation below `min_self_delegation` | x/staking | none | Delegate more, then unjail |
| Double signing | x/evidence and x/slashing | permanent (tombstoned) | Not possible: create a new validator with a new consensus key |

```bash
steemvmd tx slashing unjail --from mykey --chain-id SteemVM-Manaslu-81630 \
  --gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem
```

The validator guide covers the operator side: see [Run the oracle client](/validate/oracle).

## Begin and end block

BeginBlock order (`app/app_config.go`): `mint`, `steembridge` (fee split), `distribution` (pays out the fees
collected), `slashing` (liveness), `evidence`, `staking`, then `authz`, `epochs`, `ibc`, `steemvm`, `erc20`,
`feemarket`, `evm`. EndBlock order: `bank`, `gov`, `staking` (validator set updates and matured unbondings),
`feegrant`, `steemvm`, `erc20`, `feemarket`, `evm`, `steembridge`, `oracledata`, and `oracle` last.

Because `oracle` runs after `staking` in EndBlock, a validator jailed by `x/oracle` leaves the active set with the
next block's validator update.
