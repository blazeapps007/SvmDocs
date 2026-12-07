---
sidebar_position: 2
---

# oracledata

## Solidity Interface & ABI

`IOracleData.sol` is SteemVM's own read-only precompile over the validators' price feed (`x/oracle/data`).
It returns the latest on-chain STEEM and SBD prices to any contract.

- Address: `0x0000000000000000000000000000000000000902`
- Interface: [`IOracleData.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/oracledata/IOracleData.sol)
- ABI: [`abi.json`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/oracledata/abi.json)
  (a Hardhat artifact; the ABI is its `abi` field)

## How prices are made

Every bonded validator runs an oracle client that votes prices with a commit-reveal scheme, once per vote
period of 600 blocks (about one hour). At the end of a period, for each pair that validators holding at least
50% of bonded stake (`vote_threshold`) voted on, the chain stores the stake-weighted median. If too few
validators vote on a pair, its previous rate stays in place. A rate can therefore be one to two hours old,
or older if voting stalls. See [Oracles](../../oracles/index.md) and the
[oracle modules](/protocol/modules/oracle) for details.

| Pair | Meaning | Source used by the validators |
| --- | --- | --- |
| `STEEM/USD_External` | USD per STEEM | CoinMarketCap or CoinGecko |
| `SBD/USD_External` | USD per SBD | CoinMarketCap or CoinGecko |
| `STEEM/SBD_Internal` | SBD per STEEM, last trade on Steem's internal market | Steem `condenser_api.get_ticker` |
| `Price_Feed` | SBD per STEEM, Steem's witness median feed price | Steem `condenser_api.get_feed_history` |

Pair names are case-sensitive strings. `Price_Feed` has no `/` on purpose: it is one Steem-native value, not a
market rate.

:::tip
**Note**: These prices are for EVM consumers only. The bridge itself never reads them: deposits and
withdrawals always mint and burn STEEM and SBD 1:1, less the 0.25% bridge fee.
:::

## Queries

The precompile has no transactions.

- `getPrice`

    Returns the latest finalized rate for a pair. An unknown or not yet finalized pair returns all zeros
    instead of reverting, so probe with `rate != 0` (no real rate is 0).

    ```solidity
    function getPrice(string memory pair)
        external
        view
        returns (uint256 rate, uint256 updateEpoch, uint256 updateTime);
    ```

    - `rate`: fixed point with 18 decimals. A rate of 1.5 is `1500000000000000000`; divide by `1e18` for the
      human value.
    - `updateEpoch`: the vote period in which the rate was set (block height divided by 600).
    - `updateTime`: the block time (Unix seconds) at which the rate was set.

- `getPrices`

    Returns every finalized rate as three parallel arrays: `pairs[i]` has rate `rates[i]`, set at
    `updateTimes[i]`.

    ```solidity
    function getPrices()
        external
        view
        returns (string[] memory pairs, uint256[] memory rates, uint256[] memory updateTimes);
    ```

## Interact with the Solidity Interface

Copy `IOracleData.sol` into your project and import it. It declares the constant `ORACLEDATA_CONTRACT`.
Always check that a price is set and fresh enough for your use before you rely on it.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./IOracleData.sol";

contract SteemPriced {
    uint256 public constant MAX_AGE = 3 hours;

    /// @dev USD per STEEM, 18 decimals. Reverts if unset or stale.
    function steemUsd() public view returns (uint256 rate) {
        uint256 updatedAt;
        (rate, , updatedAt) = ORACLEDATA_CONTRACT.getPrice("STEEM/USD_External");
        require(rate != 0, "no STEEM/USD price");
        require(block.timestamp - updatedAt <= MAX_AGE, "STEEM/USD price is stale");
    }

    /// @dev USD value (18 decimals) of an amount of asteem.
    function usdValue(uint256 amountAsteem) external view returns (uint256) {
        return (amountAsteem * steemUsd()) / 1e18;
    }
}
```

From the command line:

```bash
cast call 0x0000000000000000000000000000000000000902 \
  "getPrice(string)(uint256,uint256,uint256)" "STEEM/USD_External" \
  --rpc-url https://evm.steemvmscan.com
```

The same rates are available over REST, as decimals, at
`https://api.steemvmscan.com/steemvm/oracle/data/v1/exchange_rates`.
