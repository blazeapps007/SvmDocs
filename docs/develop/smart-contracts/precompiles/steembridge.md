---
sidebar_position: 1
---

# steembridge

## Solidity Interface & ABI

`ISteemBridge.sol` is SteemVM's own precompile. It gives contracts and wallets the EVM side of the Steem
bridge (`x/oracle/bridge`, on-chain module name `steembridge`): bridge STEEM back to a Steem account, confirm a
Steem name registration, and resolve Steem account names to addresses.

- Address: `0x0000000000000000000000000000000000000900` (listed in the EVM parameter `active_static_precompiles`)
- Interface: [`ISteemBridge.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/steembridge/ISteemBridge.sol)
- ABI: [`abi.json`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/steembridge/abi.json)
  (a Hardhat artifact; the ABI is its `abi` field)
- Source: [`precompiles/steembridge/`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/precompiles/steembridge)

For how deposits, withdrawals and names work end to end, see
[Bridge STEEM in and out](/develop/get-steem/bridge-steem), [Name service for dApps](../name-service.md) and the
[steembridge module](/protocol/modules/steembridge).

| Function | Selector | Kind |
| --- | --- | --- |
| `bridgeOut(string,uint256,string)` | `0xe2f2db43` | transaction |
| `confirmName(uint64)` | `0xd01990c2` | transaction |
| `resolveName(string)` | `0xbc19bce5` | view |
| `namesOf(address)` | `0x84d2731c` | view |
| `awaitingRegistrationIds(address)` | `0x6f6cd4e4` | view |

## Transactions

Both transactions act for `msg.sender`: there is no address argument. When a contract calls them, the contract is the
sender. Neither method is `payable`, so send no value with them. They cannot run inside a `staticcall` (a `view`
context): the call fails with a write-protection error.

The precompile calls the module's message handler directly, so every rule of the Cosmos message applies, and a failed
check reverts with the module's error text as the revert reason (an `Error(string)`), for example
`amount must be a whole multiple of 10^15 asteem (one millisteem): invalid amount`.

### `bridgeOut`

```solidity
function bridgeOut(
    string calldata destinationSteemAccount,
    uint256 amountAsteem,
    string calldata memo
) external returns (bool success);
```

Burns `amountAsteem` of the caller's STEEM and records a withdrawal for the validators to pay on Steem. STEEM only:
SBD is bridged out with the Cosmos transaction `steemvmd tx steembridge bridge-out … BRIDGE_ASSET_SBD` (see
[SBD ERC-20](../sbd-erc20/sbd-erc20.md#bridge-sbd-out)).

| Rule | Revert reason contains |
| --- | --- |
| `amountAsteem` is positive | `amount must be positive` |
| `amountAsteem` is a multiple of `10^15` (whole millisteem; STEEM has 3 decimals on Steem) | `amount must be a whole multiple of 10^15 asteem` |
| `destinationSteemAccount` is a valid Steem name: 3 to 16 characters, lowercase letters, digits and `-`, `.`-separated segments each starting with a letter | `invalid steem account name` |
| `destinationSteemAccount` is not `svm.bank` | `cannot bridge out to the gateway account` |
| `memo` is at most 256 bytes of valid UTF-8 with no control characters (empty is fine) | `over the 256-byte limit`, `memo is not valid UTF-8` or `memo contains a control character` |
| bridge-outs are enabled (`bridge_out_enabled`) | `bridge out is disabled` |
| total STEEM bridged out plus this net amount does not exceed the total bridged in | `bridge-out would exceed what was bridged in` |
| the caller holds the amount | `insufficient funds` |

The chain does not check that the destination exists on Steem. Sending to `null` is a provable burn: Steem destroys
transfers to `@null`.

A 0.25% bridge fee, rounded down to whole millisteem, goes to stakers; the rest is paid on Steem with the memo byte
for byte. If the validators do not attest a payout within `withdrawal_timeout_blocks` (50,400 blocks), the chain
refunds the net amount to the caller. For a contract that refund is a plain bank credit: no contract code runs.

### `confirmName`

```solidity
function confirmName(uint64 registrationId) external returns (bool success);
```

Confirms a name registration that has reached the validators' attestation threshold, which makes the
`steem-account → address` link active. `msg.sender` must be the registration's memo-derived destination address.

| Rule | Revert reason contains |
| --- | --- |
| the registration exists | `name registration not found` |
| it is `AWAITING_CONFIRMATION` | `name registration is not awaiting confirmation` |
| `msg.sender` is its destination | `signer is not the registration's derived destination` |
| the name service is enabled | `name service is disabled` |

The Cosmos equivalent, `steemvmd tx steembridge confirm-name`, is fee-exempt; this EVM path costs normal gas. The
STEEM sent on Steem with the registration is credited to the destination when the validators attest it, so it can pay
that gas. If the Steem account already had an active link, the old one is replaced.

## Queries

### `resolveName`

```solidity
function resolveName(
    string calldata steemAccount
) external view returns (address addr, uint64 registrationId, uint64 linkedAt);
```

Resolves an active Steem account name link. Returns zero values (`addr == address(0)`) when the name has no active
link and never reverts, so contracts can probe cheaply. `linkedAt` is the SteemVM block height at which the link
became active, and `registrationId` the registration that created it. Names are matched exactly: pass the lowercase
Steem name, without `@`.

### `namesOf`

```solidity
function namesOf(address owner) external view returns (string[] memory steemAccounts);
```

Lists the Steem account names actively linked to an address, in lexicographic order. An address can hold several
names; an address with none returns an empty array.

### `awaitingRegistrationIds`

```solidity
function awaitingRegistrationIds(address destination) external view returns (uint64[] memory registrationIds);
```

Lists the registration IDs that `destination` can confirm now, in ascending order.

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

| Event | `topic0` |
| --- | --- |
| `NameConfirmed(address,uint64,string)` | `0x5ccb68f7303178e6427133b1882b36dd43a15812a4efd006560753bfe58a1ae1` |
| `BridgeOutRequested(address,string,uint256,string,uint64)` | `0xd342ab50d589bffc990aa7377b1d2fc268541bfdf87a84242ba3924e3135b794` |

The logs are emitted with the precompile's address, `0x…0900`. `amountAsteem` in `BridgeOutRequested` is the gross
amount burned, fee included. Use `withdrawalId` to follow the withdrawal:
`steemvmd query steembridge get-withdrawal <id>` or
`https://api.steemvmscan.com/steemvm/steembridge/v1/withdrawal/<id>`. Its status moves from `REQUESTED` to
`PROCESSED` once validators attest the Steem payout, or to `REFUNDED` if nothing is paid in time.

These EVM events are only emitted for calls through the precompile. Bridge-outs and name confirmations made with
Cosmos transactions emit the module's Cosmos events instead (`withdrawal_created`, `name_linked`, ...).

## Gas

The precompile charges a base cost from the Cosmos SDK's KV gas table (2,000 + 30 per calldata byte for a transaction,
1,000 + 3 per byte for a query) plus the store reads and writes the call performs. On mainnet a `bridgeOut` has used
about 89,000 to 94,000 gas and a `confirmName` about 68,000 to 74,000. Use `eth_estimateGas` rather than a fixed
limit, and remember that a transaction is charged at least half its gas limit (see
[Gas and fees](../gas-and-fees.md)).

## Interact with the Solidity Interface

Copy `ISteemBridge.sol` into your project and import it. It declares the constant `STEEMBRIDGE_CONTRACT`.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./ISteemBridge.sol";

contract SteemPayout {
    uint256 constant MILLISTEEM = 1e15;
    address public immutable owner = msg.sender;

    receive() external payable {}

    /// @dev Bridge `_amount` asteem held by this contract to a Steem account.
    /// Round down to whole millisteem first: bridgeOut rejects anything else.
    function payOut(string calldata _steemAccount, uint256 _amount, string calldata _memo) external {
        require(msg.sender == owner, "not owner");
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

### ethers.js (v6)

```js
import { ethers } from "ethers";

const abi = [
  "function confirmName(uint64 registrationId) returns (bool)",
  "function bridgeOut(string destinationSteemAccount, uint256 amountAsteem, string memo) returns (bool)",
  "function awaitingRegistrationIds(address destination) view returns (uint64[])",
  "function resolveName(string steemAccount) view returns (address addr, uint64 registrationId, uint64 linkedAt)",
  "function namesOf(address owner) view returns (string[])",
  "event BridgeOutRequested(address indexed sender, string destinationSteemAccount, uint256 amountAsteem, string memo, uint64 withdrawalId)",
  "event NameConfirmed(address indexed confirmer, uint64 registrationId, string steemAccount)",
];

const provider = new ethers.BrowserProvider(window.ethereum);
const signer = await provider.getSigner();
const bridge = new ethers.Contract("0x0000000000000000000000000000000000000900", abi, signer);

// Bridge 1.5 STEEM to @alice on Steem and read the withdrawal ID from the receipt
const receipt = await (await bridge.bridgeOut("alice", ethers.parseEther("1.5"), "thanks")).wait();
for (const log of receipt.logs) {
  const parsed = bridge.interface.parseLog(log);
  if (parsed?.name === "BridgeOutRequested") console.log("withdrawal", parsed.args.withdrawalId);
}

// Watch every bridge-out (use the WebSocket endpoint for push updates)
const ws = new ethers.WebSocketProvider("wss://evm-ws.steemvmscan.com");
new ethers.Contract(bridge.target, abi, ws).on("BridgeOutRequested", (sender, to, amount, memo, id) => {
  console.log(`#${id}: ${ethers.formatEther(amount)} STEEM from ${sender} to @${to}`);
});
```

### viem

```ts
import { createPublicClient, createWalletClient, custom, http, parseAbi, parseEther, parseEventLogs } from "viem";

const steemvm = {
  id: 81630,
  name: "SteemVM",
  nativeCurrency: { name: "STEEM", symbol: "STEEM", decimals: 18 },
  rpcUrls: { default: { http: ["https://evm.steemvmscan.com"], webSocket: ["wss://evm-ws.steemvmscan.com"] } },
  blockExplorers: { default: { name: "SVM EVM Scan", url: "https://evmscan.steemvmscan.com" } },
} as const;

const abi = parseAbi([
  "function bridgeOut(string destinationSteemAccount, uint256 amountAsteem, string memo) returns (bool)",
  "event BridgeOutRequested(address indexed sender, string destinationSteemAccount, uint256 amountAsteem, string memo, uint64 withdrawalId)",
]);
const address = "0x0000000000000000000000000000000000000900";

const publicClient = createPublicClient({ chain: steemvm, transport: http() });
const walletClient = createWalletClient({ chain: steemvm, transport: custom(window.ethereum) });
const [account] = await walletClient.requestAddresses();

// Simulate first: a rule violation shows up here as the revert reason
const { request } = await publicClient.simulateContract({
  account, address, abi, functionName: "bridgeOut", args: ["alice", parseEther("1.5"), "thanks"],
});
const hash = await walletClient.writeContract(request);
const receipt = await publicClient.waitForTransactionReceipt({ hash });
const [event] = parseEventLogs({ abi, logs: receipt.logs, eventName: "BridgeOutRequested" });
console.log(event.args.withdrawalId);
```

### Foundry

```bash
cast call 0x0000000000000000000000000000000000000900 \
  "resolveName(string)(address,uint64,uint64)" "someaccount" \
  --rpc-url https://evm.steemvmscan.com

cast call 0x0000000000000000000000000000000000000900 \
  "namesOf(address)(string[])" 0xYourAddress --rpc-url https://evm.steemvmscan.com

cast send 0x0000000000000000000000000000000000000900 \
  "bridgeOut(string,uint256,string)" "someaccount" 1000000000000000000 "memo" \
  --rpc-url https://evm.steemvmscan.com --private-key $PRIVATE_KEY
```

The precompile does not exist on a plain `anvil` node or in a forked EVM. Test calls to it against a local SteemVM
node (see [Testnet](/develop/testnet)), or mock it with `vm.etch` and `vm.mockCall` in Foundry unit tests.
