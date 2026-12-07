---
sidebar_position: 4
---

# Steem Integration

SteemVM is bridged to the Steem blockchain. STEEM and SBD move in and out through the gateway account
**`@svm.bank`** on Steem, and Steem accounts can be linked to SteemVM addresses with the name service. This page
explains what a smart contract can do with both, through the [steembridge precompile](./precompiles/steembridge.md)
at `0x0000000000000000000000000000000000000900`.

## How the bridge works

The bridge is run by the validators, not by a light client. Every bonded validator runs an oracle client that
watches `@svm.bank` on Steem and submits an *attestation* for each transfer it sees. An event takes effect once
validators holding at least **2/3 of the bonded stake** have attested the same facts. `@svm.bank` itself is a
multisig controlled by the validators, with signer weights that follow stake and a 75% approval threshold.

| | Steem → SteemVM (deposit) | SteemVM → Steem (bridge-out) |
| --- | --- | --- |
| Started by | a transfer to `@svm.bank` on Steem | `bridgeOut` (precompile) or `MsgBridgeOut` (CLI) |
| On SteemVM | `asteem` / `asbd` minted to the memo's address | coins burned, `Withdrawal` recorded |
| Settled by | ≥ 2/3 of stake attesting the deposit | the multisig paying on Steem, then ≥ 2/3 attesting the payout |
| Fee | 0.25% to stakers | 0.25% to stakers |
| Timeout | unconfirmed deposit expires after 50400 blocks (~3.5 days) | unpaid withdrawal refunded after 50400 blocks (~3.5 days) |

Amounts on Steem have 3 decimals; on SteemVM they have 18. One millisteem (0.001 STEEM) is
`10^15` asteem, and every bridged amount is a whole number of millisteem. The bridge fee is rounded down to
whole millisteem.

## Receiving deposits in a contract

A deposit is credited to whatever address its Steem memo names, contracts included. To fund a contract from
Steem, send STEEM or SBD to `svm.bank` with the contract's address as the memo:

```text
0x1234567890abcdef1234567890abcdef12345678
svm-deposit 0x1234567890abcdef1234567890abcdef12345678
```

The minted coins go straight into the contract's balance through the bank module. **No contract code runs**:
`receive()` and `fallback()` are not called and no event is emitted in the EVM. If your contract tracks
deposits per user, it cannot see bridge deposits this way. Design for it, for example by letting users bridge to
their own address first and then call your contract with `msg.value`.

SBD arrives as `asbd` and shows up in the [SBD ERC-20](./sbd-erc20/sbd-erc20.md) balance of the address.

## The name service

The name service links a Steem account name to a SteemVM address, for example `alice → 0xabc…`. A link
proves that whoever controls the Steem account's active key named that address, and that the address accepted.

### Registering a name

1. **On Steem**, the account to be linked sends at least **0.001 STEEM** to `svm.bank` with the memo
   `svm-register <address>` (a `0x…` or `steem1…` address).
2. **Validators attest** the transfer. At 2/3 of stake the registration becomes *awaiting confirmation*, and
   the STEEM sent with it is credited to the address, so the address can pay gas for the next step.
3. **The address confirms** by calling `confirmName(registrationId)` on the precompile (from MetaMask, normal
   gas), or with `steemvmd tx steembridge confirm-name <id>` (fee-exempt). Find the ID with
   `awaitingRegistrationIds(address)`. The link is now active.

A registration that is not attested within 50400 blocks (~3.5 days), or not confirmed within 50400 blocks
after it was attested, expires. If the Steem account was already linked, confirming a new registration
replaces the old link: the Steem account is the root of trust, so its owner can move the name at any time.
One address can hold several names.

Validators use the name service for their identity: a validator's moniker must be an active name owned by its
operator account (see [Staking](./precompiles/staking.md#validator-identity-gate)).

### Using names in contracts

- **Pay a Steem user by name.** `resolveName("alice")` returns the linked address, or `address(0)` if there is
  no active link. It never reverts.
- **Show names for an address.** `namesOf(addr)` returns every Steem name actively linked to it.
- **Resolve at the time of use.** Links can be replaced, so don't store a resolved address for later. Resolve
  again in the transaction that pays.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./ISteemBridge.sol";

contract PayBySteemName {
    /// @dev Forward the STEEM sent with this call to the address linked to a Steem account.
    function pay(string calldata steemAccount) external payable {
        (address to, , ) = STEEMBRIDGE_CONTRACT.resolveName(steemAccount);
        require(to != address(0), "Steem account is not linked");
        (bool ok, ) = to.call{value: msg.value}("");
        require(ok, "transfer failed");
    }
}
```

### A contract can own a name

The confirmation must come from the registration's destination address, and a contract can be that address.
Register with the contract's address in the memo, and give the contract a function that calls
`STEEMBRIDGE_CONTRACT.confirmName(id)`, protected so only its owner can trigger it. `confirmName` uses the
calling contract as `msg.sender`.

## Bridging out from a contract

`bridgeOut(destinationSteemAccount, amountAsteem, memo)` burns STEEM from `msg.sender`. Called from a contract,
it burns **the contract's own** STEEM and pays it to a Steem account. Uses include paying winnings, payroll
or refunds straight to Steem accounts, or bridging to an exchange's Steem account with its deposit memo.

```solidity
// Pay 2.5 STEEM held by this contract to @alice on Steem.
STEEMBRIDGE_CONTRACT.bridgeOut("alice", 2.5 ether, "order 1234");
```

Things to handle:

- **Amount**: positive and a multiple of `10^15` asteem. Round down before calling.
- **Fee**: 0.25% of the amount (rounded down to whole millisteem) goes to stakers. `@alice` receives the
  rest.
- **Destination**: a valid Steem account name, 3 to 16 characters, not `svm.bank`. `null` burns provably.
  The precompile does not check that the account exists on Steem, so check names off-chain or resolve them.
- **Memo**: at most 256 bytes of UTF-8 without control characters. It reaches Steem unchanged.
- **Solvency guard**: the call reverts if the total bridged out of STEEM would exceed the total bridged in.
- **Refunds**: if the payout is not attested within 50400 blocks (~3.5 days), the net amount is refunded to
  the sender, which is the contract. Like deposits, the refund is a bank credit and runs no contract code.
- **STEEM only**: the precompile cannot bridge SBD. SBD goes out with the CLI (see
  [SBD ERC-20](./sbd-erc20/sbd-erc20.md#bridge-sbd-out)).

Each call emits `BridgeOutRequested(sender, destinationSteemAccount, amountAsteem, memo, withdrawalId)`.
Off-chain, follow the withdrawal through its `withdrawalId`:

```bash
steemvmd query steembridge get-withdrawal <id>
curl https://api.steemvmscan.com/steemvm/steembridge/v1/withdrawal/<id>
```

Its status goes from `REQUESTED` to `PROCESSED` when validators attest the Steem payout, or to `REFUNDED`.
The payout is one Steem transaction from `svm.bank`: a transfer carrying your memo, plus a `custom_json`
naming the withdrawal. It usually arrives within minutes.

## Limits and parameters

| Item | Value |
| --- | --- |
| Gateway account on Steem | `svm.bank` (fixed in the chain code) |
| Confirmation threshold | 2/3 of bonded stake (`bridge_confirmation_threshold`) |
| Bridge fee | 0.25% (`bridge_fee_bps` 25), on deposits and bridge-outs |
| Smallest unit | 0.001 STEEM or SBD = `10^15` asteem or asbd |
| Bridge-out memo | at most 256 bytes, UTF-8, no control characters |
| Deposit / withdrawal / name timeouts | 50400 blocks each (~3.5 days) |
| Minimum name registration | 0.001 STEEM (`name_registration_min_millisteem` 1) |
| Minimum / maximum bridge amount | none (`minimum_bridge_amount` and `maximum_bridge_amount` are 0) |
| Steem anchor | transfers in Steem blocks before `relayer_start_block` 111044119 are never attested |

Read the live values with `steemvmd query steembridge params` or
`https://api.steemvmscan.com/steemvm/steembridge/v1/params`, and the totals bridged in and out with
`steemvmd query steembridge bridge-statistics`. Reserves held by `@svm.bank` are shown on
[svmapp.com](https://svmapp.com).

## Further reading

- [steembridge precompile](./precompiles/steembridge.md) and [oracledata precompile](./precompiles/oracledata.md)
- [steembridge module](/protocol/modules/steembridge)
- [`Instructions/README.md` §11](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/README.md),
  name service and bridge-out from MetaMask
- [`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md),
  the validators' bridge protocol
