---
sidebar_position: 3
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
| Timeout | unconfirmed deposit expires after 50,400 blocks | unpaid withdrawal refunded after 50,400 blocks |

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

The name service links a Steem account name to a SteemVM address, for example `alice → 0xabc…`. The Steem account
sends at least 0.001 STEEM to `svm.bank` with the memo `svm-register <address>`, validators attest it, and the
address confirms with `confirmName(registrationId)`. Contracts then resolve names with `resolveName` (returns
`address(0)` for an unlinked name, never reverts) and `namesOf`. Validators use it for their identity (see
[Staking](./precompiles/staking.md#validator-identity-gate)).

The full flow, statuses, timeouts, dApp examples and queries are on [Name service for dApps](./name-service.md).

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
- **Refunds**: if the payout is not attested within 50,400 blocks, the net amount is refunded to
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
| Deposit / withdrawal / name timeouts | 50,400 blocks each (about 3.5 to 4 days) |
| Minimum name registration | 0.001 STEEM (`name_registration_min_millisteem` 1) |
| Minimum / maximum bridge amount | none (`minimum_bridge_amount` and `maximum_bridge_amount` are 0) |
| Steem anchor | transfers in Steem blocks before `relayer_start_block` 111044119 are never attested |

Read the live values with `steemvmd query steembridge params` or
`https://api.steemvmscan.com/steemvm/steembridge/v1/params`, and the totals bridged in and out with
`steemvmd query steembridge bridge-statistics`. Reserves held by `@svm.bank` are shown on
[svmapp.com](https://svmapp.com).

## Further reading

- [Bridge STEEM in and out](/develop/get-steem/bridge-steem), the user-side rules and queries
- [Name service for dApps](./name-service.md)
- [steembridge precompile](./precompiles/steembridge.md) and [oracledata precompile](./precompiles/oracledata.md)
- [steembridge module](/protocol/modules/steembridge)
- [`Instructions/README.md` §11](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/README.md),
  name service and bridge-out from MetaMask
- [`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md),
  the validators' bridge protocol
