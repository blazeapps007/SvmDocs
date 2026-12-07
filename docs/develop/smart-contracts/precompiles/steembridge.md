---
sidebar_position: 1
---

# steembridge

## Solidity Interface & ABI

`ISteemBridge.sol` is SteemVM's own precompile. It gives contracts and wallets the EVM side of the Steem
bridge (`x/oracle/bridge`, on-chain module name `steembridge`): bridge STEEM back to a Steem account, confirm a
Steem name registration, and resolve Steem account names to addresses.

- Address: `0x0000000000000000000000000000000000000900`
- Interface: [`ISteemBridge.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/steembridge/ISteemBridge.sol)
- ABI: [`abi.json`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/steembridge/abi.json)
  (a Hardhat artifact; the ABI is its `abi` field)

For how deposits, withdrawals and names work end to end, see [Steem integration](../steem-integration.md)
and the [steembridge module](/protocol/modules/steembridge).

## Transactions

Both transactions act for `msg.sender`: there is no address argument. When a contract calls them, the
contract is the sender. Neither method is `payable`.

- `bridgeOut`

    Burns `amountAsteem` of the caller's STEEM and records a withdrawal for the validators to pay out on
    Steem. Rules:

    - `amountAsteem` must be positive and a whole number of millisteem, a multiple of `10^15`
      (`1000000000000000`); STEEM has 3 decimals on Steem.
    - `destinationSteemAccount` must be a valid Steem account name (3 to 16 characters) and not `svm.bank`.
      Sending to `null` is a provable burn: Steem destroys transfers to `@null`.
    - `memo` is at most 256 bytes, valid UTF-8, with no control characters. The Steem payout carries it
      unchanged, so an exchange deposit memo arrives intact.
    - The chain never lets more STEEM out than came in: the call reverts if the total bridged out would
      exceed the total bridged in.
    - A 0.25% bridge fee (rounded down to whole millisteem) goes to stakers; the rest is paid on Steem.

    STEEM only. To bridge SBD out, use the Cosmos transaction `steemvmd tx steembridge bridge-out` with
    `BRIDGE_ASSET_SBD` (see [SBD ERC-20](../sbd-erc20/sbd-erc20.md)).

    ```solidity
    function bridgeOut(
        string calldata destinationSteemAccount,
        uint256 amountAsteem,
        string calldata memo
    ) external returns (bool success);
    ```

- `confirmName`

    Confirms a name registration that has reached the validators' attestation threshold, which makes the
    `steem-account → address` link active. `msg.sender` must be the registration's memo-derived destination
    address, otherwise the call reverts. The Cosmos equivalent (`steemvmd tx steembridge confirm-name`) is
    fee-exempt; this EVM path costs normal gas. The STEEM sent on Steem with the registration (at least
    0.001 STEEM) is credited to the destination when the validators attest it, so it can pay that gas.

    ```solidity
    function confirmName(uint64 registrationId) external returns (bool success);
    ```

## Queries

- `resolveName`

    Resolves an active Steem account name link. Returns zero values (`addr == address(0)`) when the name has
    no active link. It does not revert, so contracts can probe cheaply. `linkedAt` is the SteemVM block
    height at which the link became active.

    ```solidity
    function resolveName(
        string calldata steemAccount
    ) external view returns (address addr, uint64 registrationId, uint64 linkedAt);
    ```

- `namesOf`

    Lists the Steem account names actively linked to an address. An address can hold several names.

    ```solidity
    function namesOf(
        address owner
    ) external view returns (string[] memory steemAccounts);
    ```

- `awaitingRegistrationIds`

    Lists the registration IDs that a destination address can confirm now.

    ```solidity
    function awaitingRegistrationIds(
        address destination
    ) external view returns (uint64[] memory registrationIds);
    ```

## Events

```solidity
/// @notice Emitted when a name registration is confirmed and the link becomes active.
event NameConfirmed(
    address indexed confirmer,
    uint64 registrationId,
    string steemAccount
);

/// @notice Emitted when asteem is burned for withdrawal to Steem.
event BridgeOutRequested(
    address indexed sender,
    string destinationSteemAccount,
    uint256 amountAsteem,
    string memo,
    uint64 withdrawalId
);
```

`amountAsteem` in `BridgeOutRequested` is the gross amount burned, fee included. Use `withdrawalId` to follow
the withdrawal: `steemvmd query steembridge get-withdrawal <id>` or
`https://api.steemvmscan.com/steemvm/steembridge/v1/withdrawal/<id>`. Its status moves from `REQUESTED` to
`PROCESSED` once validators attest the Steem payout, or to `REFUNDED` if nothing is paid within
`withdrawal_timeout_blocks` (50400 blocks, about 3.5 days), when the net amount returns to the sender
automatically.

## Interact with the Solidity Interface

Copy `ISteemBridge.sol` into your project and import it. It declares the constant `STEEMBRIDGE_CONTRACT`.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./ISteemBridge.sol";

contract SteemPayout {
    uint256 constant MILLISTEEM = 1e15;

    /// @dev Bridge `_amount` asteem held by this contract to a Steem account.
    /// Round down to whole millisteem first: bridgeOut rejects anything else.
    function payOut(string calldata _steemAccount, uint256 _amount, string calldata _memo) external {
        uint256 amount = (_amount / MILLISTEEM) * MILLISTEEM;
        require(amount > 0, "below 0.001 STEEM");
        STEEMBRIDGE_CONTRACT.bridgeOut(_steemAccount, amount, _memo);
    }

    /// @dev The address linked to a Steem account, or address(0).
    function addressOf(string calldata _steemAccount) external view returns (address addr) {
        (addr, , ) = STEEMBRIDGE_CONTRACT.resolveName(_steemAccount);
    }
}
```

:::tip
**Note**: This example has no access control: anyone could send the contract's STEEM anywhere. Restrict
`payOut` in a real contract.
:::

From a wallet with ethers.js:

```js
const abi = [
  "function confirmName(uint64 registrationId) returns (bool)",
  "function awaitingRegistrationIds(address destination) view returns (uint64[])",
  "function resolveName(string steemAccount) view returns (address addr, uint64 registrationId, uint64 linkedAt)",
  "function bridgeOut(string destinationSteemAccount, uint256 amountAsteem, string memo) returns (bool)",
];
const bridge = new ethers.Contract("0x0000000000000000000000000000000000000900", abi, signer);

const ids = await bridge.awaitingRegistrationIds(await signer.getAddress());
if (ids.length > 0) await bridge.confirmName(ids[0]);

// Bridge 1.5 STEEM to @alice on Steem
await bridge.bridgeOut("alice", ethers.parseEther("1.5"), "thanks");
```

With Foundry:

```bash
cast call 0x0000000000000000000000000000000000000900 \
  "resolveName(string)(address,uint64,uint64)" "someaccount" \
  --rpc-url https://evm.steemvmscan.com

cast send 0x0000000000000000000000000000000000000900 \
  "bridgeOut(string,uint256,string)" "someaccount" 1000000000000000000 "memo" \
  --rpc-url https://evm.steemvmscan.com --private-key $PRIVATE_KEY
```
