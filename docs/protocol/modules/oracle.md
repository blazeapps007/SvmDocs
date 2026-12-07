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
| **Price** (`x/oracle/data`) | Every vote period (600 blocks, ~1 hour) in which the validator is bonded | The validator revealed a vote that is within `reward_band` of the median on every pair that finalized |
| **Bridge** (`x/oracle/bridge`) | Every deposit and withdrawal payout that reaches the 2/3 threshold while the validator is bonded | The validator attested the event, at the latest `bridge_grace_blocks` after it finalized (from v0.0.9) |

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

A failing validator is slashed by `slash_fraction` of its stake (its delegators included) and jailed. Then the tally
is cleared and the next window starts from zero. Failures to slash one validator are logged and don't halt the
chain.

With the default values, a validator must keep its oracle client running and caught up: missing every price vote
or every bridge attestation for one window, or averaging below 50% across both, costs 1% of its stake and jails it.
A jailed validator unjails with `steemvmd tx slashing unjail` once its oracle client works again (see
[Run the oracle client](/validate/oracle)).

#### Proposal 1

Governance proposal 1 (expedited, passed) set `slash_window` to `100800` (~7 days) and `slash_fraction` to `0.001`
(0.1%) as temporary relief while the bridge grace period was being built. Mainnet runs with those values. The
v0.0.9 upgrade [restores the defaults](#upgrade-v009); it will be proposed as governance proposal #3 and is not on
chain yet.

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
   its vote: the first 40 hex characters of `sha256("{salt}:{exchange_rates}:{validator}")`. A new prevote replaces
   the previous one.
2. **Vote (reveal).** In period `N + 1`, it sends `MsgAggregateExchangeRateVote` with the salt and the
   `exchange_rates` string (for example
   `Price_Feed:0.104052785478363220,SBD/USD_External:0.389553843661871850,…`). The prevote must come from an earlier
   vote period (`ErrPrevoteNotExpired` otherwise), and the hash must match. The prevote is consumed. A prevote not
   revealed in the next period expires.

The exact hashing
and decimal formatting rules are in the repository's
[`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md).

Only bonded validators can prevote and vote. Price-feed transactions pay normal fees; they aren't fee-exempt like
bridge attestations.

#### Tally

At the end of each vote period (block height a multiple of `vote_period`), for each whitelisted pair:

- each revealed vote from a validator that is still bonded is weighted by its bonded tokens;
- if the votes for the pair hold at least `vote_threshold` (50%) of the total bonded stake, the pair finalizes: its
  rate becomes the stake-weighted median, stored with `update_epoch = height / vote_period` and the block time;
- otherwise the previous rate stays.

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

The genesis state holds only the parameters.

### x/oracle/data

| Object | Key prefix | Description |
| --- | --- | --- |
| `Params` | `p_oracledata` | Module parameters |
| `ExchangeRate` | `exchange_rate/` + pair | `pair`, `rate`, `update_epoch`, `update_time` |
| `AggregateExchangeRatePrevote` | `prevote/` + validator | `hash`, `voter`, `submit_block` |
| `AggregateExchangeRateVote` | `vote/` + validator | `exchange_rates`, `voter` (until the period's tally) |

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

Either way it emits one `oracle_slashing_restore` event. The same upgrade adds the bridge grace period
(`bridge_grace_blocks`, 100 blocks). v0.0.9 will be proposed as governance proposal #3; it isn't on chain yet.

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

`x/oracle` has no query service. Its parameters are set in genesis and changed only by governance.

### x/oracle/data

| Key | Type | Value | Description |
| --- | --- | --- | --- |
| `vote_period` | uint64 | `600` | Blocks per vote period (~1 hour) |
| `vote_threshold` | sdk.Dec | `0.5` | Share of bonded stake that must vote a pair for it to finalize |
| `reward_band` | sdk.Dec | `0.02` | Band around the median that counts as in band (±2%) |
| `miss_band` | sdk.Dec | `0.03` | Not used by any code |
| `whitelist` | []string | `STEEM/USD_External`, `STEEM/SBD_Internal`, `SBD/USD_External`, `Price_Feed` | Pairs voted on |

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
