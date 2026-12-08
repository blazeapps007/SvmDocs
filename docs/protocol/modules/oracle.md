# `oracle`

## Abstract

This document specifies SteemVM's oracle module family. It has two parts:

- **`x/oracle`** (store key `oracle`), the parent module: the **unified slashing engine**. It keeps one
  participation counter per validator, fed by both oracle duties, and slashes and jails validators that neglect
  them.
- **`x/oracle/data`** (store key `oracledata`, protobuf package `steemvm.oracle.data.v1`): the on-chain **price
  feed**. Validators publish STEEM and SBD prices with a commit-reveal vote, and the chain stores the stake-weighted
  median.

The second oracle duty, attesting Steem bridge events, belongs to the [`steembridge`](steembridge.md) module
(`x/oracle/bridge`), which reports into the same counter.

Every bonded validator runs an off-chain oracle client next to its node. The client watches Steem, fetches prices
and submits the transactions; the chain binary itself never sends them. Three interchangeable clients exist (Go,
Python and JavaScript). See [Run the oracle client](/validate/oracle).

## Contents

1. **[Concepts](#concepts)**
2. **[State](#state)**
3. **[Messages](#messages)**
4. **[End Block](#end-block)**
5. **[Upgrade v0.0.9](#upgrade-v009)**
6. **[Events](#events)**
7. **[Parameters](#parameters)**
8. **[Errors](#errors)**
9. **[Client](#client)**

## Concepts

### Oracle duties

A bonded validator has two duties:

| Duty | Opportunity | Hit |
| --- | --- | --- |
| **Price** (`x/oracle/data`) | Every vote period (600 blocks, ~1 hour): each validator bonded at the period's tally gets one | The validator revealed a vote that is within `reward_band` of the median on every pair that finalized |
| **Bridge** (`x/oracle/bridge`) | Every deposit and withdrawal payout that reaches the 2/3 threshold: each validator bonded when it finalized, and still bonded when it is reported, gets one | The validator attested the event, at the latest `bridge_grace_blocks` after it finalized (from the v0.0.9 upgrade; before it, by the finalizing block) |

If no pair finalizes in a vote period, every validator that revealed a vote counts as a hit and the others as misses.
Name registrations are not a duty.

### Slash window

The counters run over a **slash window** of `slash_window` blocks. At the last block of each window (when the block
height is a multiple of `slash_window`), every validator with a tally is judged:

1. A duty with no opportunities in the window is **inactive** and doesn't count. A validator with no active duty
   isn't judged.
2. Each active duty's rate is `hits / opportunities`. The **combined score** is the weighted average of the active
   rates, with the weights `w_price` and `w_bridge` renormalized over the active duties: `score = Σ w·rate / Σ w`.
3. The validator is slashed if
   - any active duty's rate is at or below `duty_floor` (reason `price_duty_floor` or `bridge_duty_floor`), or
   - the combined score is below `min_valid_per_window` (reason `below_min_valid`).

`duty_floor` is the anti-masking rule. It is `0`, so a validator that hits **none** of an active duty is slashed
even if its other duty is perfect and its combined score would pass. A single pooled counter would hide this.

A failing validator is slashed by `slash_fraction` of its bonded stake (its delegators included) through x/staking's
`Slash`, at the current height, and jailed through x/staking's `Jail`; an `oracle_slash` event records the validator,
the reason and the score. Then every tally is cleared and the next window starts from zero. A failure to slash or
jail one validator is logged and doesn't halt the chain.

The jail sets no lock time (unlike x/slashing's downtime jail, which lasts `downtime_jail_duration`): once its oracle
client works again, the operator can unjail at once with `steemvmd tx slashing unjail`, provided its self-delegation
still meets its `min_self_delegation`. The slashed tokens are burned by x/staking. See
[Run the oracle client](/validate/oracle) and [Staking and slashing](staking.md).

With the default values, a validator must keep its oracle client running and caught up: missing every price vote
or every bridge attestation for one window, or averaging below 50% across both, costs 1% of its stake and jails it.

#### Example

Over one window a validator had 24 price opportunities and hit 20, and 10 bridge opportunities and hit 0. Both
duties are active. The combined score is `(0.5 × 20/24 + 0.5 × 0/10) / 1 ≈ 0.417`, below `min_valid_per_window`, but
the validator is slashed first for `bridge_duty_floor`: its bridge rate of 0 is at or below `duty_floor`. With 10
bridge hits instead, the score would be about `0.917` and no duty at the floor: no slash.

#### Proposal 1

Governance proposal 1 (expedited, passed on 2026-11-25) set `slash_window` to `100800` (~7 days) and
`slash_fraction` to `0.001` (0.1%) as temporary relief while the bridge grace period was being built. Mainnet runs
with those values. The v0.0.9 upgrade [restores the defaults](#upgrade-v009); it will be proposed as governance
proposal #3 and is not on chain yet. See [Governance](gov.md#proposal-history).

### Price feed

The price feed publishes four values, the module's `whitelist`:

| Pair | Source used by the oracle clients |
| --- | --- |
| `STEEM/USD_External` | CoinMarketCap or CoinGecko (chosen by the operator) |
| `SBD/USD_External` | CoinMarketCap or CoinGecko |
| `STEEM/SBD_Internal` | The Steem internal market (`get_ticker` on the validator's Steem node) |
| `Price_Feed` | The Steem witness price feed (`get_feed_history` on the validator's Steem node) |

#### Commit and reveal

Votes are committed before they are revealed, so no validator can copy another's prices:

1. **Prevote (commit).** In vote period `N`, the validator sends `MsgAggregateExchangeRatePrevote` with a hash of
   its vote: the first 40 hex characters of `sha256("{salt}:{exchange_rates}:{validator}")`, where `validator` is the
   `steem1…` account address that signs. The prevote is stored with the current height as `submit_block`. A new
   prevote replaces the previous one; an empty hash is rejected (`ErrInvalidHash`).
2. **Vote (reveal).** In period `N + 1`, it sends `MsgAggregateExchangeRateVote` with the salt and the
   `exchange_rates` string (for example
   `Price_Feed:0.104052785478363220,SBD/USD_External:0.389553843661871850,…`). The prevote must have been submitted
   before the start of the current vote period (`ErrPrevoteNotExpired` otherwise), and the recomputed hash must match
   (`ErrHashVerification`). The prevote is consumed and the parsed vote stored until the period's tally.

The `exchange_rates` string is a comma-separated list of `PAIR:rate` entries. Each entry is split at its last `:`;
a pair may appear only once and a rate must be a non-negative decimal (`ErrInvalidExchangeRate` otherwise). At each
tally, prevotes submitted more than one vote period earlier and never revealed are deleted.

The exact hashing
and decimal formatting rules are in the repository's
[`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md).

Only bonded validators can prevote and vote. Price-feed transactions pay normal fees; they aren't fee-exempt like
bridge attestations.

#### Tally

At the end of each vote period (block height a multiple of `vote_period`), for each whitelisted pair:

- each revealed vote from a validator that is still bonded is weighted by its bonded tokens; votes from validators
  that have unbonded since are ignored, and a rate of zero or below doesn't count as a vote for that pair;
- if the votes for the pair hold at least `vote_threshold` (50%) of the total bonded stake, the pair finalizes: its
  rate becomes the stake-weighted median, stored with `update_epoch = height / vote_period` and the block time, and
  an `exchange_rate_update` event is emitted;
- otherwise the previous rate stays, and nobody is scored on that pair.

The median is computed by sorting the pair's votes by rate and taking the first rate at which the cumulative voting
power reaches half of the power that voted on the pair. For example, with votes of `0.10` (30% of the voted power),
`0.11` (25%) and `0.12` (45%), the median is `0.11`.

The price-feed threshold is 50%. The bridge's threshold is 2/3.

A voter is **in band** if, on every pair that finalized, it voted a rate within `reward_band` (±2%) of the median.
The in-band voters are the period's price-duty hits; every bonded validator gets one opportunity. Then all
revealed votes are cleared.

`miss_band` is a parameter that is validated (it must be at least `reward_band`) but no code uses it.

Contracts read the rates through the oracledata precompile at `0x0000000000000000000000000000000000000902`
(`getPrice(string pair)` and `getPrices()`). See the [oracledata precompile](/develop/smart-contracts/precompiles/oracledata)
and [Oracles](/develop/oracles).

## State

### x/oracle

| Object | Key prefix | Description |
| --- | --- | --- |
| `Params` | `p_oracle` | Module parameters |
| `ValidatorTally` | `tally/` + operator address | `price_opportunities`, `price_hits`, `bridge_opportunities`, `bridge_hits` for the current window |

Store key `oracle`, consensus version 1. The genesis state holds only the parameters; tallies are not exported.

### x/oracle/data

| Object | Key prefix | Description |
| --- | --- | --- |
| `Params` | `p_oracledata` | Module parameters |
| `ExchangeRate` | `exchange_rate/` + pair | `pair`, `rate`, `update_epoch`, `update_time` |
| `AggregateExchangeRatePrevote` | `prevote/` + validator | `hash`, `voter`, `submit_block` |
| `AggregateExchangeRateVote` | `vote/` + validator | `exchange_rates`, `voter` (until the period's tally) |

Store key `oracledata`, consensus version 1. Prevotes and votes are keyed by the validator's operator address bytes;
the `voter` field shows it as `steemvaloper1…`. The genesis state holds the parameters and the current exchange rates.

## Messages

### x/oracle

| Message | Signer | Description |
| --- | --- | --- |
| `MsgUpdateParams` | gov module account | Replace the parameters (governance proposal) |

### x/oracle/data

| Message | Signer | Description |
| --- | --- | --- |
| `MsgAggregateExchangeRatePrevote` | bonded validator (`validator`) | Commit `hash` for the next vote period |
| `MsgAggregateExchangeRateVote` | bonded validator (`validator`) | Reveal `salt` and `exchange_rates` |
| `MsgUpdateParams` | gov module account | Replace the parameters (governance proposal) |

`validator` is the bech32 `steem1…` account address of the validator's operator, the address that signs.

## End Block

- `x/oracle/data`: at the end of each vote period, tallies the votes, stores the finalized rates, clears the
  votes, expires old prevotes, and reports the in-band voters to `x/oracle`.
- `x/oracle/bridge`: reports bridge events whose grace period has ended (see
  [steembridge](steembridge.md#bridge-duty-and-oracle-slashing)).
- `x/oracle` runs **last**: at the end of each slash window, it judges every validator, slashes and jails the
  failing ones, and clears the tallies.

## Upgrade v0.0.9

The v0.0.9 upgrade handler calls `RestoreSlashing`, ending proposal 1's relief:

- If the parameters still hold proposal 1's values (`slash_window` 100800 and `slash_fraction` 0.001), it restores
  the defaults (`14400` and `0.01`) and clears the current tallies, which were counted without the grace period.
- If governance has changed either value since, it leaves both alone.

Either way it emits one `oracle_slashing_restore` event in the upgrade block. The same binary makes the bridge grace
period effective: `bridge_grace_blocks` (100 blocks) is already in mainnet's genesis, but v0.0.8 doesn't read it.
v0.0.9 will be proposed as governance proposal #3; it isn't on chain yet. See [Upgrades](upgrade.md#v009).

## Events

| Module | Type | Attributes |
| --- | --- | --- |
| `x/oracle` | `oracle_slash` | `validator`, `reason`, `score` |
| `x/oracle` | `oracle_slashing_restore` | `restored`, `slash_window`, `slash_fraction`, `previous_slash_window`, `previous_slash_fraction`, `tallies_cleared` |
| `x/oracle`, `x/oracle/data` | `parameters_updated` | |
| `x/oracle/data` | `aggregate_prevote` | `validator`, `hash` |
| `x/oracle/data` | `aggregate_vote` | `validator`, `exchange_rate` |
| `x/oracle/data` | `exchange_rate_update` | `pair`, `exchange_rate` |

## Parameters

### x/oracle

| Key | Type | Default | Mainnet | Description |
| --- | --- | --- | --- | --- |
| `slash_window` | uint64 | `14400` (~1 day) | `100800` (~7 days, proposal 1) | Blocks per slash window |
| `slash_fraction` | sdk.Dec | `0.01` | `0.001` (proposal 1) | Share of stake slashed on failure |
| `min_valid_per_window` | sdk.Dec | `0.5` | `0.5` | Minimum combined score |
| `w_price` | sdk.Dec | `0.5` | `0.5` | Weight of the price duty |
| `w_bridge` | sdk.Dec | `0.5` | `0.5` | Weight of the bridge duty |
| `duty_floor` | sdk.Dec | `0` | `0` | An active duty at or below this rate is slashed regardless of the score |
| `reward_distribution_window` | uint64 | `432000` | `432000` | Reserved; no oracle rewards are paid |
| `bridge_grace_blocks` | uint64 | `100` | `100` | Blocks after a bridge event finalizes in which an attestation still counts (used from v0.0.9) |

`x/oracle` has no query service: read its parameters from the genesis file, the governance proposals that changed
them, or an exported state. They are changed only by governance, with `/steemvm.oracle.v1.MsgUpdateParams` (the
whole set is replaced; see [proposal 1](../steemvmd-cli/proposal-draft.md#example-a-parameter-change) for an example).

`Params.Validate` requires `slash_window` and `reward_distribution_window` to be positive, `slash_fraction`,
`min_valid_per_window` and `duty_floor` to be in [0, 1], and `w_price` and `w_bridge` to be non-negative and not both
zero. Neither `reward_distribution_window` nor any reward logic is used by the code.

### x/oracle/data

| Key | Type | Default and mainnet | Description |
| --- | --- | --- | --- |
| `vote_period` | uint64 | `600` | Blocks per vote period (~1 hour) |
| `vote_threshold` | sdk.Dec | `0.5` | Share of bonded stake that must vote a pair for it to finalize |
| `reward_band` | sdk.Dec | `0.02` | Band around the median that counts as in band (±2%) |
| `miss_band` | sdk.Dec | `0.03` | Not used by any code |
| `whitelist` | []string | `STEEM/USD_External`, `STEEM/SBD_Internal`, `SBD/USD_External`, `Price_Feed` | Pairs voted on |

Changed only by governance, with `/steemvm.oracle.data.v1.MsgUpdateParams`. `Params.Validate` requires a positive
`vote_period`, a `vote_threshold` in (0, 1], `reward_band` and `miss_band` in [0, 1] with `reward_band` not above
`miss_band`, and a non-empty `whitelist` without empty or duplicate pairs.

:::warning
The oracle clients vote on the four pairs above. A pair added to the `whitelist` without a client update never
finalizes; a pair removed stops updating, and its last stored rate stays readable with an ever older `update_time`.
:::

## Errors

### x/oracle/data

| Code | Error |
| --- | --- |
| 1100 | expected gov account as only signer for proposal message |
| 1101 | signer is not a currently bonded validator |
| 1102 | no aggregate prevote found for this validator |
| 1103 | no aggregate vote found for this validator |
| 1104 | prevote was not submitted in a previous vote period |
| 1105 | revealed vote does not match the committed prevote hash |
| 1106 | invalid exchange_rates string |
| 1107 | no exchange rate for this pair |
| 1108 | invalid prevote hash |

`x/oracle` registers only 1100 (expected gov account as only signer for proposal message).

## Client

### CLI

| Command | Description |
| --- | --- |
| `steemvmd q oracledata params` | Price-feed parameters |
| `steemvmd q oracledata exchange-rates` | All current rates |
| `steemvmd q oracledata exchange-rate [pair]` | One rate |
| `steemvmd q oracledata aggregate-prevote [validator]` | A validator's pending commit |
| `steemvmd q oracledata aggregate-vote [validator]` | A validator's revealed vote in the current period |
| `steemvmd tx oracledata aggregate-exchange-rate-prevote [validator] [hash]` | Commit (normally sent by the oracle client) |
| `steemvmd tx oracledata aggregate-exchange-rate-vote [validator] [salt] [exchange-rates]` | Reveal (normally sent by the oracle client) |

`[validator]` is the validator's `steem1…` account address, in queries too. The parent `x/oracle` module has no CLI
commands.

```bash
steemvmd q oracledata exchange-rate STEEM/USD_External --node https://rpc.steemvmscan.com:443
steemvmd q oracledata aggregate-prevote steem1... --node https://rpc.steemvmscan.com:443
```

### gRPC and REST

| Query | REST endpoint |
| --- | --- |
| `Params` | `/steemvm/oracle/data/v1/params` |
| `ExchangeRate` | `/steemvm/oracle/data/v1/exchange_rate/{pair}` |
| `ExchangeRates` | `/steemvm/oracle/data/v1/exchange_rates` |
| `AggregatePrevote` | `/steemvm/oracle/data/v1/aggregate_prevote/{validator}` |
| `AggregateVote` | `/steemvm/oracle/data/v1/aggregate_vote/{validator}` |

For example,
[`https://api.steemvmscan.com/steemvm/oracle/data/v1/exchange_rates`](https://api.steemvmscan.com/steemvm/oracle/data/v1/exchange_rates).
The REST route `exchange_rate/{pair}` works only for a pair without `/` (`Price_Feed`); for the other pairs use
`exchange_rates`, gRPC or `steemvmd q oracledata exchange-rate`.
