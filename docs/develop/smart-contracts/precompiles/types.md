---
sidebar_position: 8
---

# Types

The cosmos/evm precompiles share their common structs through one file,
[`common/Types.sol`](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/common/Types.sol). The staking,
distribution, ICS20, ICS02, gov and slashing interfaces import it as `../common/Types.sol`, so keep it next to
them when you copy the interfaces into your project. SteemVM's own `ISteemBridge.sol` and `IOracleData.sol`
do not use it.

Amounts in these structs are integers in the base denomination: `asteem` for STEEM and `asbd` for SBD, both
with 18 decimals.

- `Types.sol` (cosmos/evm v0.7.5)

```solidity
/// @dev Allocation represents a single allocation for an IBC fungible token transfer.
struct ICS20Allocation {
    string   sourcePort;
    string   sourceChannel;
    Coin[]   spendLimit;
    string[] allowList;
    string[] allowedPacketData;
}

/// @dev Dec represents a fixed point decimal value. The value is stored as an integer, and the
/// precision is stored as a uint8. The value is multiplied by 10^precision to get the actual value.
struct Dec {
    uint256 value;
    uint8 precision;
}

/// @dev Coin is a struct that represents a token with a denomination and an amount.
struct Coin {
    string denom;
    uint256 amount;
}

/// @dev DecCoin is a struct that represents a token with a denomination, an amount and a precision.
struct DecCoin {
    string denom;
    uint256 amount;
    uint8 precision;
}

/// @dev PageResponse is a struct that represents a page response.
struct PageResponse {
    bytes nextKey;
    uint64 total;
}

/// @dev PageRequest is a struct that represents a page request.
struct PageRequest {
    bytes key;
    uint64 offset;
    uint64 limit;
    bool countTotal;
    bool reverse;
}

/// @dev Height is a monotonically increasing data type
/// that can be compared against another Height for the purposes of updating and
/// freezing clients
///
/// Normally the RevisionHeight is incremented at each height while keeping
/// RevisionNumber the same. However some consensus algorithms may choose to
/// reset the height in certain conditions e.g. hard forks, state-machine
/// breaking changes In these cases, the RevisionNumber is incremented so that
/// height continues to be monotonically increasing even as the RevisionHeight
/// gets reset
struct Height {
    // the revision that the client is currently on
    uint64 revisionNumber;
    // the height within the given revision
    uint64 revisionHeight;
}
```

## Notes

- **`Coin`** is used for inputs such as deposits: `Coin({denom: "asteem", amount: 10 ether})` is 10 STEEM.
- **`DecCoin`** is used for rewards and commission, which can be fractional. The real amount is
  `amount / 10^precision` in the coin's base denomination.
- **`PageRequest`**: pass an empty request (`PageRequest("", 0, 0, false, false)`) for the first page with
  the default limit, then pass the returned `PageResponse.nextKey` as `key` to get the next page.
- **`Height`**: SteemVM's own IBC revision number is `81630`, taken from the chain ID
  `SteemVM-Manaslu-81630`.
