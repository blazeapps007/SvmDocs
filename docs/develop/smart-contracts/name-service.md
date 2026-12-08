---
sidebar_position: 4
---

# Name Service for dApps

SteemVM's name service links a Steem account name to a SteemVM address, for example `alice → 0xabc…`. A link proves
two things: whoever controls the Steem account's active key named that address, and the address accepted. dApps use
it to show Steem usernames instead of hex addresses, to pay Steem users by name, and to let users prove which Steem
account they are. Validators use it for their identity: a validator's moniker must be an active name owned by its
operator account.

The name service is part of the `steembridge` module (see [SvmNS](/protocol/modules/svmns) for the module view). From
the EVM you reach it through the [steembridge precompile](./precompiles/steembridge.md) at
`0x0000000000000000000000000000000000000900`.

## How a name gets linked

```text
Steem                       Validators                     SteemVM address (0x… / steem1…)
-----                       ----------                     -------------------------------
transfer ≥ 0.001 STEEM  ->  attest the transfer       ->   registration AWAITING_CONFIRMATION
to svm.bank, memo           (2/3 of bonded stake)          + the STEEM sent is credited (no fee)
"svm-register <address>"
                                                           confirmName(id) from that address
                                                      ->   link ACTIVE, NameConfirmed event
```

1. **On Steem**, the account to be linked sends at least `0.001 STEEM` (`name_registration_min_millisteem` = 1) to
   `svm.bank` with the memo `svm-register <address>`. The address can be a `0x…` or a `steem1…` address, separated
   from `svm-register` by a space or tab. Only STEEM transfers register names: an SBD transfer with this memo is an
   ordinary deposit.
2. **Validators attest** the transfer (`MsgSubmitNameRegistration`). The registration is `PENDING` until validators
   with 2/3 of the bonded stake agree, then becomes `AWAITING_CONFIRMATION`. At that moment the STEEM sent with it is
   credited to the address in full, with no bridge fee, so a new address can pay gas for the next step. If the memo
   has no valid address, the registration becomes `UNCLAIMABLE` instead.
3. **The address confirms** the registration. Only the memo's address can do this, which proves it accepts the link:
   - from an EVM wallet or a contract: `confirmName(registrationId)` on the precompile (costs normal gas, about
     68,000 to 74,000 on mainnet so far);
   - from the CLI: `steemvmd tx steembridge confirm-name <registration-id>`, which is fee-exempt for the confirming
     address (up to a per-block cap).

   The registration becomes `ACTIVE`, the link is installed, and the precompile emits `NameConfirmed`.

### Timeouts

`name_pending_timeout_blocks` (50,400 blocks, about 3.5 to 4 days) applies to each phase separately: a registration
that stays `PENDING` that long after it was created, or `AWAITING_CONFIRMATION` that long after it was attested,
becomes `EXPIRED`. The STEEM credited at attestation stays with the address either way. To try again, send a new
registration transfer.

### Re-linking and multiple names

- **The Steem account is the root of trust.** If `alice` is already linked and a new registration from `alice` is
  confirmed, the old link is replaced in the same transaction: the old registration becomes `SUPERSEDED` and the chain
  emits a `name_superseded` event. The owner of the Steem account can move the name at any time.
- **One address can hold several names.** `namesOf(address)` returns all of them.
- **A name has at most one address.** `resolveName(name)` returns it.

### Registration statuses

| Status | Meaning |
| --- | --- |
| `NAME_REGISTRATION_STATUS_PENDING` | attestations are being collected |
| `NAME_REGISTRATION_STATUS_AWAITING_CONFIRMATION` | attested; waiting for the address to confirm |
| `NAME_REGISTRATION_STATUS_ACTIVE` | confirmed; this registration is the name's current link |
| `NAME_REGISTRATION_STATUS_UNCLAIMABLE` | the memo had no valid address, or the amount was below the minimum |
| `NAME_REGISTRATION_STATUS_EXPIRED` | a phase timed out |
| `NAME_REGISTRATION_STATUS_SUPERSEDED` | was active, then replaced by a newer confirmed registration |

## Guide your users through registration

A dApp can run the whole flow for a user who has a Steem account and an EVM wallet:

1. Show the memo to send: `svm-register 0x…` with the user's connected address, and the destination `svm.bank`.
   Steem wallets such as Steem Keychain can prefill a transfer; the dApp never needs the user's Steem keys.
2. Poll `awaitingRegistrationIds(user)` until it returns an ID. This usually takes one to two minutes, because
   validators only attest irreversible Steem blocks.
3. Ask the user to send `confirmName(id)`. The STEEM credited in step 2 pays the gas.
4. Read the result with `namesOf(user)`.

With ethers v6:

```js
import { ethers } from "ethers";

const NAME_SERVICE = "0x0000000000000000000000000000000000000900";
const abi = [
  "function awaitingRegistrationIds(address destination) view returns (uint64[])",
  "function confirmName(uint64 registrationId) returns (bool)",
  "function namesOf(address owner) view returns (string[])",
  "function resolveName(string steemAccount) view returns (address addr, uint64 registrationId, uint64 linkedAt)",
  "event NameConfirmed(address indexed confirmer, uint64 registrationId, string steemAccount)",
];

const provider = new ethers.BrowserProvider(window.ethereum);
const signer = await provider.getSigner();
const user = await signer.getAddress();
const ns = new ethers.Contract(NAME_SERVICE, abi, signer);

// Wait until the validators have attested the registration transfer
let ids = [];
while (ids.length === 0) {
  ids = await ns.awaitingRegistrationIds(user);
  if (ids.length === 0) await new Promise((r) => setTimeout(r, 10_000));
}

// Confirm the oldest one and show the linked names
await (await ns.confirmName(ids[0])).wait();
console.log(await ns.namesOf(user)); // e.g. ["alice"]
```

With viem:

```ts
import { createPublicClient, http, parseAbi } from "viem";

const steemvm = {
  id: 81630,
  name: "SteemVM",
  nativeCurrency: { name: "STEEM", symbol: "STEEM", decimals: 18 },
  rpcUrls: { default: { http: ["https://evm.steemvmscan.com"] } },
} as const;

const client = createPublicClient({ chain: steemvm, transport: http() });
const abi = parseAbi([
  "function resolveName(string steemAccount) view returns (address addr, uint64 registrationId, uint64 linkedAt)",
  "function namesOf(address owner) view returns (string[])",
]);

const [addr, registrationId, linkedAt] = await client.readContract({
  address: "0x0000000000000000000000000000000000000900",
  abi,
  functionName: "resolveName",
  args: ["alice"],
});
// addr is 0x0000000000000000000000000000000000000000 when "alice" has no active link
```

## Use names in contracts

- **Resolve at the time of use.** `resolveName` returns `address(0)` for a name with no active link and never reverts,
  so check the result. Links can be replaced, so resolve again in the transaction that pays instead of storing an
  address for later.
- **Reverse lookup.** `namesOf(owner)` lists every name actively linked to an address, in lexicographic order. There
  is no "primary name": pick one in your UI, or let the user choose.
- **Proof of a Steem account.** `resolveName("alice") == msg.sender` proves the caller controls the address `alice`
  linked. Gate features on it, for example "only the owner of a Steem account can claim this".

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./ISteemBridge.sol";

contract SteemTips {
    /// @dev Forward the STEEM sent with this call to the address linked to a Steem account.
    function tip(string calldata steemAccount) external payable {
        (address to, , ) = STEEMBRIDGE_CONTRACT.resolveName(steemAccount);
        require(to != address(0), "Steem account is not linked");
        (bool ok, ) = to.call{value: msg.value}("");
        require(ok, "transfer failed");
    }

    /// @dev True if the caller is the address currently linked to `steemAccount`.
    function isOwnerOf(string calldata steemAccount) public view returns (bool) {
        (address linked, , ) = STEEMBRIDGE_CONTRACT.resolveName(steemAccount);
        return linked != address(0) && linked == msg.sender;
    }
}
```

`ISteemBridge.sol` declares `STEEMBRIDGE_CONTRACT`; copy it from the
[SteemVM repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/steembridge/ISteemBridge.sol).

### A contract can own a name

The confirmation must come from the registration's address, and a contract can be that address. Send the registration
with the contract's address in the memo, and give the contract a function that calls
`STEEMBRIDGE_CONTRACT.confirmName(id)`, restricted to its owner. The precompile sees the contract as `msg.sender`.

## Index name changes

- **EVM log:** `NameConfirmed(address indexed confirmer, uint64 registrationId, string steemAccount)` from
  `0x…0900`, topic `0x5ccb68f7303178e6427133b1882b36dd43a15812a4efd006560753bfe58a1ae1`. It is only emitted for
  confirmations made through the precompile.
- **Cosmos events** (every path, including `confirm-name` from the CLI): `name_linked` (attributes `registration_id`,
  `steem_account`, `address`), `name_superseded` (`steem_account`, `old_registration_id`, `old_address`,
  `registration_id`), `name_registration_awaiting`, `name_registration_unclaimable` and `name_registration_expired`.
  Read them from CometBFT `block_results` or a WebSocket subscription.

## REST and CLI queries

| Query | REST (`https://api.steemvmscan.com`) | CLI (`steemvmd query steembridge …`) |
| --- | --- | --- |
| active link of a name | `/steemvm/steembridge/v1/name/{steem_account}` | `resolve-name <steem-account>` |
| names linked to an address | `/steemvm/steembridge/v1/names_by_address/{address}` | `names-by-address <address>` |
| registrations awaiting an address | `/steemvm/steembridge/v1/awaiting_name_registrations_by_destination/{address}` | `awaiting-name-registrations-by-destination <address>` |
| a registration by ID | `/steemvm/steembridge/v1/name_registration/{id}` | `name-registration <id>` |
| a registration by Steem transfer | `/steemvm/steembridge/v1/name_registration_by_txid/{txid}/{op_index}` | `name-registration-by-txid <txid> <op-index>` |
| every registration of a Steem account | `/steemvm/steembridge/v1/name_registrations_by_account/{steem_account}` | `name-registrations-by-account <steem-account>` |
| pending registrations | `/steemvm/steembridge/v1/pending_name_registrations` | `pending-name-registrations` |
| registrations awaiting confirmation | `/steemvm/steembridge/v1/awaiting_name_registrations` | `awaiting-name-registrations` |

Addresses in REST paths and CLI arguments are bech32 (`steem1…`).

## Limits

| Item | Value |
| --- | --- |
| Minimum registration transfer | 0.001 STEEM (`name_registration_min_millisteem` 1) |
| Credit on attestation | the full amount sent, no bridge fee |
| Timeout per phase | 50,400 blocks (`name_pending_timeout_blocks`) |
| Name service switch | `name_service_enabled` (on); when off, registrations and confirmations are refused |
| Steem account names | 3 to 16 characters, Steem's naming rules |
