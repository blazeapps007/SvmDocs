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
- Source: [`precompiles/oracledata/`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/precompiles/oracledata)

| Function | Selector | Kind |
| --- | --- | --- |
| `getPrice(string)` | `0x524f3889` | view |
| `getPrices()` | `0xbd9a548b` | view |

## How prices are made

Every bonded validator runs an oracle client that votes prices with a commit-reveal scheme, once per vote
period of 600 blocks (`vote_period`, about an hour). The tally runs in the last block of each period (a height
divisible by 600). For each pair that validators holding at least 50% of bonded stake (`vote_threshold`) voted
on, the chain stores the stake-weighted median. If too few validators vote on a pair, its previous rate stays in
place. A rate can therefore be one to two hours old, or older if voting stalls. See
[Oracles](../../oracles/index.md) and the [oracle modules](/protocol/modules/oracle) for details.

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

A few things to keep in mind when you use a rate:

- **Pick the right pair.** `STEEM/USD_External` and `SBD/USD_External` come from market data sites;
  `STEEM/SBD_Internal` is the last trade on Steem's internal market and can be thin; `Price_Feed` is the witness
  median that Steem itself uses for SBD conversions.
- **Cross rates.** A USD value of SBD-denominated STEEM, for example, is
  `rate(STEEM/SBD_Internal) * rate(SBD/USD_External) / 1e18`. Multiply before dividing to keep precision.
- **Staleness.** The tally runs at most once per vote period, so set your maximum age to at least two vote periods
  (about two hours plus margin) or your contract will reject prices during normal operation.
- **Manipulation.** A stake-weighted median from validators is robust against single bad votes, but it is not a
  time-weighted average. Don't use it alone to price large liquidations.

### ethers.js (v6)

```js
import { ethers } from "ethers";

const provider = new ethers.JsonRpcProvider("https://evm.steemvmscan.com");
const oracle = new ethers.Contract(
  "0x0000000000000000000000000000000000000902",
  [
    "function getPrice(string pair) view returns (uint256 rate, uint256 updateEpoch, uint256 updateTime)",
    "function getPrices() view returns (string[] pairs, uint256[] rates, uint256[] updateTimes)",
  ],
  provider,
);

const [rate, , updateTime] = await oracle.getPrice("STEEM/USD_External");
console.log(ethers.formatUnits(rate, 18), new Date(Number(updateTime) * 1000));

const [pairs, rates] = await oracle.getPrices();
pairs.forEach((p, i) => console.log(p, ethers.formatUnits(rates[i], 18)));
```

### viem

```ts
import { createPublicClient, formatUnits, http, parseAbi } from "viem";

const client = createPublicClient({
  chain: {
    id: 81630,
    name: "SteemVM",
    nativeCurrency: { name: "STEEM", symbol: "STEEM", decimals: 18 },
    rpcUrls: { default: { http: ["https://evm.steemvmscan.com"] } },
  },
  transport: http(),
});

const [rate, updateEpoch, updateTime] = await client.readContract({
  address: "0x0000000000000000000000000000000000000902",
  abi: parseAbi(["function getPrice(string pair) view returns (uint256 rate, uint256 updateEpoch, uint256 updateTime)"]),
  functionName: "getPrice",
  args: ["Price_Feed"],
});
console.log(formatUnits(rate, 18));
```

### Foundry

```bash
cast call 0x0000000000000000000000000000000000000902 \
  "getPrice(string)(uint256,uint256,uint256)" "STEEM/USD_External" \
  --rpc-url https://evm.steemvmscan.com

cast call 0x0000000000000000000000000000000000000902 \
  "getPrices()(string[],uint256[],uint256[])" --rpc-url https://evm.steemvmscan.com
```

The same rates are available over REST, as decimals, at
`https://api.steemvmscan.com/steemvm/oracle/data/v1/exchange_rates`. The single-pair route
`/steemvm/oracle/data/v1/exchange_rate/{pair}` only works for `Price_Feed`: a pair name containing `/` does not fit
in the URL path (the gateway answers `Not Implemented`, also when the `/` is encoded as `%2F`). Read those pairs from
`exchange_rates`, the precompile, or `steemvmd query oracledata exchange-rate <pair>`.

## Gas

Both methods are queries: they cost the Cosmos SDK's base read cost (1,000 gas + 3 per calldata byte) plus the store
reads. Called from a transaction on mainnet, `getPrices()` returns four pairs and the whole transaction is estimated at
about 23,300 gas, including the 21,000 base transaction cost. Off-chain `eth_call` reads cost nothing.

The precompile has no events: a rate update is a Cosmos event (`exchange_rate_update`, attributes `pair` and
`exchange_rate`) emitted in the tally block.
