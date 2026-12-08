---
sidebar_position: 1
---

# Oracles

An oracle is a piece of software that retrieves data from external sources and feeds it into smart contracts on the
blockchain. This enables smart contracts to respond to real-world events, trigger automated actions, and execute their
intended functions, e.g. pricing an asset in US dollars.

SteemVM has a price oracle built into the chain itself: the `oracledata` module (`x/oracle/data`). SteemVM's
validators feed it Steem-related prices with a commit-reveal vote, and any contract can read the result from the
`oracledata` precompile. No third-party oracle network is documented for SteemVM at this time.

## The SteemVM price feed

### Pairs

| Pair                 | Meaning                                         | Source used by the validators' oracle clients                  |
| -------------------- | ----------------------------------------------- | -------------------------------------------------------------- |
| `STEEM/USD_External` | STEEM price in USD                              | CoinMarketCap or CoinGecko (each validator chooses)            |
| `SBD/USD_External`   | SBD price in USD                                | CoinMarketCap or CoinGecko (each validator chooses)            |
| `STEEM/SBD_Internal` | STEEM price in SBD on Steem's internal market   | Steem `condenser_api.get_ticker` (latest trade)                |
| `Price_Feed`         | Steem's witness median feed price               | Steem `condenser_api.get_feed_history` (`current_median_history`) |

The list of voted pairs is the module's `whitelist` parameter.

### How the rates are set

- **Vote period:** `vote_period` is 600 blocks, about an hour (about 66 minutes at the current ~6.6 s block time).
  The tally runs in blocks whose height is a multiple of 600.
- **Commit-reveal:** in one vote period each bonded validator commits a hash of its prices (a prevote); in the next
  period it reveals the prices and the salt. A reveal that doesn't match its commit, or comes late, is discarded.
  This stops validators from copying each other's prices.
- **Tally:** at the end of each vote period the chain computes, for every pair, the median of the revealed prices
  weighted by each validator's bonded stake. The rate is only updated if the votes for that pair represent at least
  `vote_threshold` (50%) of the bonded stake; otherwise the previous rate stays in place.
- **Accountability:** validators whose price is within `reward_band` (2%) of the median have done their price duty.
  Missed or out-of-band votes count as misses in SteemVM's oracle slashing engine (`x/oracle`), together with missed
  bridge attestations. See the [oracle module](/protocol/modules/oracle).

Because the rate is refreshed once per vote period, a price can be up to one to two hours old. Always check the update
time before you rely on a price.

## Reading prices from a contract

The `oracledata` precompile lives at `0x0000000000000000000000000000000000000902`. It is read-only. Its interface is
[`IOracleData.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/oracledata/IOracleData.sol):

```solidity
interface IOracleData {
    function getPrice(string memory pair)
        external view
        returns (uint256 rate, uint256 updateEpoch, uint256 updateTime);

    function getPrices()
        external view
        returns (string[] memory pairs, uint256[] memory rates, uint256[] memory updateTimes);
}
```

- `rate` is fixed-point with 18 decimals: a rate of 1.5 is `1500000000000000000`, so `rate / 1e18` is the human value.
- `updateEpoch` is the vote period the rate was set in (block height divided by `vote_period`), and `updateTime` is
  the block time (unix seconds).
- An unknown pair, or one that has never finalized, returns all zeros instead of reverting. No real rate is 0, so
  check `rate != 0`.

Example: read STEEM/USD and reject stale prices.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.18;

import "./IOracleData.sol";

contract SteemPrice {
    // Two vote periods (about 66 minutes each at current block times) plus margin
    uint256 public constant MAX_AGE = 3 hours;

    function steemUsd() external view returns (uint256 rate) {
        uint256 updateTime;
        (rate, , updateTime) = ORACLEDATA_CONTRACT.getPrice("STEEM/USD_External");
        require(rate != 0, "no STEEM/USD price");
        require(block.timestamp - updateTime <= MAX_AGE, "stale STEEM/USD price");
    }
}
```

`ORACLEDATA_CONTRACT` is declared in `IOracleData.sol`. See the
[oracledata precompile](/develop/smart-contracts/precompiles/oracledata) page for more.

## Reading prices off-chain

The same rates are available over the Cosmos REST API and the CLI:

```bash
# all finalized rates
curl https://api.steemvmscan.com/steemvm/oracle/data/v1/exchange_rates

# one pair
curl https://api.steemvmscan.com/steemvm/oracle/data/v1/exchange_rate/Price_Feed

# module parameters (vote period, threshold, bands, whitelist)
curl https://api.steemvmscan.com/steemvm/oracle/data/v1/params

# CLI
steemvmd query oracledata exchange-rates --node https://rpc.steemvmscan.com:443
```

:::note
The `oracledata` price feed is for applications. The STEEM and SBD bridge does not use it: bridging always mints and
burns 1:1.
:::

## How do Oracles work?

```text
   +-------------+        +-------------+        +-------------+        +-------------+
   | Price       |        | Validator   |        | oracledata  |        |  Smart      |
   | sources     |        | oracle      |        | module      |        |  Contract   |
   +-------------+        +-------------+        +-------------+        +-------------+
          |                      |                      |                      |
          |  Fetch prices        |                      |                      |
          |<---------------------|                      |                      |
          |                      |  Prevote (commit)    |                      |
          |                      |--------------------->|                      |
          |                      |  Vote (reveal)       |                      |
          |                      |--------------------->|                      |
          |                      |                      |  Weighted median     |
          |                      |                      |  at end of period    |
          |                      |                      |                      |
          |                      |                      |  getPrice(pair)      |
          |                      |                      |<---------------------|
          |                      |                      |  rate, epoch, time   |
          |                      |                      |--------------------->|
```

In this diagram:

* Price sources are CoinMarketCap or CoinGecko for the USD prices and a Steem RPC node for the internal market and
the witness feed price.
* The validator oracle is the off-chain client every SteemVM validator runs (Go, Python or JS). Besides prices, it
attests bridge events and signs for the `svm.bank` multisig. See [Run the oracle client](/validate/oracle).
* The `oracledata` module checks each reveal against its commit and, at the end of every vote period, stores the
stake-weighted median for each pair.
* The smart contract reads the stored rate through the precompile at `0x…0902`. Reading is a plain `view` call: there
is no request/response round trip and no fee to the oracle.
