---
sidebar_position: 5
---

# IBC Transfer

## Solidity Interface & ABI

`ICS20I.sol` is an interface through which Solidity contracts can send fungible tokens to other chains over
IBC ([ICS-20](https://github.com/cosmos/ibc/tree/main/spec/app/ics-020-fungible-token-transfer)). This is
convenient for developers as they don’t need to know the implementation details behind the `transfer`
module in [ibc-go](https://ibc.cosmos.network/). Instead, they can perform IBC transfers using the Ethereum
interface they are familiar with.

- Address: `0x0000000000000000000000000000000000000802`
- Interface: [`ICS20I.sol` in cosmos/evm v0.7.5](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/ics20/ICS20I.sol)
- ABI: [`abi.json`](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/ics20/abi.json)

:::tip
**Note**: SteemVM (ibc-go v11) has no IBC clients or channels open yet, so there is nowhere to send a
transfer today. The precompile is active and ready for when a channel is opened. Check
[IBC channels](/protocol/ibc-channels) for the current state.
:::

## Transactions

- `transfer`

    Sends an ICS-20 transfer. `sender` must equal `msg.sender`, or the call reverts, so a contract can only
    send its own tokens. `receiver` is the recipient's address on the destination chain.
    For IBC v2 packets, leave `sourcePort` empty and put the client ID in `sourceChannel`.
    Set `timeoutHeight` (relative to the current height) or `timeoutTimestamp` (absolute, in nanoseconds
    since the Unix epoch); a value of 0 disables that timeout.

    ```solidity
    function transfer(
        string memory sourcePort,
        string memory sourceChannel,
        string memory denom,
        uint256 amount,
        address sender,
        string memory receiver,
        Height memory timeoutHeight,
        uint64 timeoutTimestamp,
        string memory memo
    ) external returns (uint64 nextSequence);
    ```

## Queries

- `denoms`

    Returns all IBC denominations known to the chain.

    ```solidity
    function denoms(
        PageRequest memory pageRequest
    )
        external
        view
        returns (
            Denom[] memory denoms,
            PageResponse memory pageResponse
        );
    ```

- `denom`

    Returns one denomination by its hash.

    ```solidity
    function denom(
        string memory hash
    ) external view returns (Denom memory denom);
    ```

- `denomHash`

    Returns the hash of a denomination trace.

    ```solidity
    function denomHash(
        string memory trace
    ) external view returns (string memory hash);
    ```

The interface declares these structs:

```solidity
/// @dev Denom contains the base denomination for ICS20 fungible tokens and the
/// source tracing information path.
struct Denom {
    /// base denomination of the relayed fungible token.
    string base;
    /// trace contains a list of hops for multi-hop transfers.
    Hop[] trace;
}

/// @dev Hop defines a port ID, channel ID pair specifying where
/// tokens must be forwarded next in a multi-hop transfer.
struct Hop {
    string portId;
    string channelId;
}
```

`Height` and the pagination structs are in [Types](./types.md).

## Events

```solidity
event IBCTransfer(
    address indexed sender,
    string indexed receiver,
    string sourcePort,
    string sourceChannel,
    string denom,
    uint256 amount,
    string memo
);
```

## Interact with the Solidity Interface

Copy `ICS20I.sol` and `common/Types.sol` from cosmos/evm v0.7.5 into your project and import the interface.
The contract below sends STEEM it holds to another chain once a channel exists.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./precompiles/ics20/ICS20I.sol";

contract IbcSender {
    /// @dev Send `_amount` asteem held by this contract over IBC.
    /// @param _channel The source channel on SteemVM, e.g. "channel-0".
    /// @param _receiver The recipient address on the destination chain.
    function sendSteem(
        string memory _channel,
        string memory _receiver,
        uint256 _amount
    ) external returns (uint64) {
        return ICS20_CONTRACT.transfer(
            "transfer",
            _channel,
            "asteem",
            _amount,
            address(this),
            _receiver,
            Height(0, 0),                                  // no height timeout
            uint64(block.timestamp + 1 hours) * 1e9,       // timestamp timeout, in nanoseconds
            ""
        );
    }
}
```
