# `steembridge`

## Abstract

This document specifies SteemVM's `steembridge` module. Its Go code lives in `x/oracle/bridge` (import path
`steemvm/x/oracle/bridge`), but its on-chain module name and store key are `steembridge` and its protobuf package is
`steemvm.steembridge.v1`.

The module connects SteemVM to the Steem blockchain. It handles:

- **bridge-in (deposits)**: STEEM or SBD sent on Steem to the gateway account `@svm.bank` is credited on SteemVM as
  `asteem` or `asbd`;
- **bridge-out (withdrawals)**: `asteem` or `asbd` burned on SteemVM is paid out on Steem from `@svm.bank`, or refunded
  automatically if it isn't paid in time;
- the **name service**: verified links from a Steem username to a SteemVM address, used for validator identity;
- **validator identity data** parsed from validators' staking descriptions;
- **bridge statistics**: totals bridged in and out;
- the chain's **fee split** and its only **burn point**.

The bridge is **attestation-based**, not a light client. Bonded validators each watch Steem with their
[oracle client](/validate/oracle) and submit attestations; an event takes effect when attestations from
validators holding at least 2/3 of the bonded stake agree on the same facts. The gateway account is a constant in
the code, `svm.bank` (`types.GatewayAccount`), and can't be changed by governance.

STEEM has no inflation on SteemVM: every STEEM in circulation was bridged in from Steem (including the genesis
allocation, funded on Steem before launch).

## Contents

1. **[Concepts](#concepts)**
2. **[State](#state)**
3. **[Messages](#messages)**
4. **[Begin Block](#begin-block)**
5. **[End Block](#end-block)**
6. **[Events](#events)**
7. **[Parameters](#parameters)**
8. **[Errors](#errors)**
9. **[Client](#client)**

## Concepts

### Attestation and quorum

Each bridge event (a deposit, a withdrawal payout or a name registration) is identified on Steem by its transaction
ID and operation index. A bonded validator's oracle submits the facts it observed: block, timestamp, sender or
account, amount, asset, memo. The module records one confirmation per validator, grouped by the exact set of facts.
When the bonded tokens of the validators that confirmed one set of facts reach `bridge_confirmation_threshold` of all
bonded tokens (`0.666666666666666667`), the event resolves. A validator can't confirm the same event twice, and only
currently bonded validators can attest.

Attestations for Steem blocks before the chain's anchor, `relayer_start_block` (`111044119`), are rejected
(`ErrSteemBlockBeforeAnchor`), so nothing from before the launch can be credited. Oracle clients also check
`relayer_start_block_id` against their Steem node.

### Amounts

Steem amounts have 3 decimals; SteemVM amounts have 18. Attestations carry Steem's integer unit (millisteem, or
millisbd for SBD), and the module converts with a factor of `10^15`: `1.000 STEEM = 1000 millisteem =
10^18 asteem`.

### Bridge fee

Deposits and bridge-outs pay a fee of `bridge_fee_bps` basis points: 25, which is 0.25%. The fee is computed in
whole millisteem and **rounds down**, the remainder staying with the user: `100.000 STEEM` bridged in credits
`99.750 STEEM`, and `1.000 SBD` credits `0.998 SBD` (the fee of 2.5 millisbd rounds down to 2). The fee goes to the
`bridge_reward` module account and is paid **100% to stakers** (see [Fee split and burn](#fee-split-and-burn)).
Name registrations pay no fee.

### Deposits (bridge-in)

1. A user sends STEEM or SBD on Steem to `@svm.bank` with a memo naming the destination: a `steem1…` address or a
   `0x…` address, optionally after the prefix `svm-deposit` (for example `svm-deposit 0x…`).
2. Each validator's oracle submits `MsgAttestDeposit` with the transfer's facts. The first one creates a `Deposit`
   record in status `PENDING`.
3. At the threshold, the module derives the destination from the memo, in consensus, and:
   - mints the gross amount into the `steemblackhole` module account, sends the net amount to the destination and
     the fee to `bridge_reward`, and marks the deposit `MINTED`. A `0x…` memo and a `steem1…` memo for the same 20
     bytes credit the same account;
   - or, if the memo names no valid address or the amount is outside `minimum_bridge_amount`/`maximum_bridge_amount`
     (0 = no limit), marks it `UNCLAIMABLE` and credits nothing.
4. A deposit still `PENDING` after `deposit_timeout_blocks` (`50400`, ~3.5 days) becomes `EXPIRED`. Its
   confirmations are cleared so the same Steem transfer can be attested again from scratch.

### Withdrawals (bridge-out)

1. A user sends `MsgBridgeOut` (or calls `bridgeOut` on the [steembridge precompile](#precompile)) with a Steem
   destination account, an amount in `asteem` or `asbd` (a whole number of millisteem), a memo and the asset.
2. The module checks the request (see [guards](#bridge-out-guards)), moves the net amount to `steemblackhole`, which is
   burned at the end of the block, and the fee to `bridge_reward`, and writes an immutable `Withdrawal` record with
   status `REQUESTED`.
3. The chain itself sends nothing on Steem. The validators' oracle clients jointly sign one Steem transaction from
   the `@svm.bank` multisig: a transfer to the destination carrying the user's memo, plus a `custom_json` naming the
   withdrawal. See [svm.bank multisig](/validate/svm-bank-multisig).
4. Validators attest the payout with `MsgAttestWithdrawalPayout`. The recipient, memo, amount and asset they observed
   on Steem must match the withdrawal. At the threshold, the withdrawal becomes `PROCESSED`.
5. **Automatic refund.** A withdrawal still `REQUESTED` after `withdrawal_timeout_blocks` (`50400`, ~3.5 days) is
   refunded in EndBlock: the net amount is minted back to the sender and the withdrawal becomes `REFUNDED`. No
   attestation, gateway action or governance vote is needed. The bridge fee is not refunded.

The refund is a deliberate trade-off: a payout that still lands on Steem after the refund would pay the user twice.
The chain never pays a refunded withdrawal again: a late payout attestation on a `REFUNDED` withdrawal changes
nothing and only emits `withdrawal_payout_attested_after_refund`, so it is visible in an audit.

Bridging out to the Steem account `null` is an ordinary withdrawal; Steem destroys transfers to `@null`, so it is a
provable burn.

#### Bridge-out guards

A bridge-out is refused if:

- `bridge_out_enabled` is off;
- the destination isn't a valid Steem account name, or is the gateway `svm.bank`;
- the memo is longer than 256 bytes or contains control characters;
- the amount isn't positive, isn't a whole multiple of `10^15` (one millisteem), or is below `minimum_bridge_amount`;
- the asset's total bridged out plus this net amount would exceed its total bridged in
  (`ErrExceedsBridgedAmount`). "Bridged in" includes the genesis allocation and refunds. This keeps the chain from
  ever owing more STEEM or SBD than `@svm.bank` received, whatever else happens on chain.

### Name service

The name service links a Steem username to a SteemVM address. The Steem account itself is the root of trust:

1. The Steem account sends at least `name_registration_min_millisteem` (`1`, 0.001 STEEM) to `@svm.bank` with the
   memo `svm-register <address>`.
2. Validators attest it with `MsgSubmitNameRegistration`. At the threshold the registration becomes
   `AWAITING_CONFIRMATION`, and the amount sent is credited to the address (with no fee), so it can pay gas for the
   next step.
3. The address confirms with `MsgConfirmName` (or `confirmName` on the precompile). The link becomes `ACTIVE`:
   `steem-username → address`. If the username already had an active link, the old one is marked `SUPERSEDED`.

A registration that stays in either phase for longer than `name_pending_timeout_blocks` (`50400`, ~3.5 days) expires.
The clock restarts when it reaches `AWAITING_CONFIRMATION`, so the address always gets the full window to confirm.

### Validator identity

SteemVM has no anonymous validators. The chain wraps x/staking's message server (`app/stakinggate`) so that
`MsgCreateValidator` and `MsgEditValidator` are rejected unless:

- the validator's `moniker` is an `ACTIVE` name link owned by the operator's account, and
- `description.details` contains the Steem public keys in the form `owner=STM…;active=STM…;posting=STM…`.

The check applies on every route: direct transactions, `authz`, ICA, governance and the EVM staking precompile. It
is skipped when `name_service_enabled` is off. Genesis validators skip it, because the module's parameters aren't
set yet when genesis transactions are delivered. The `ValidatorIdentity` query returns the parsed username and keys
of any validator.

### Fee exemption

Validator duties ride free. SteemVM's Cosmos ante handler (`app/ante_steembridge.go`) skips the fee for:

- `MsgAttestDeposit`, `MsgAttestWithdrawalPayout` and `MsgSubmitNameRegistration` from a bonded validator, up to 100
  per validator per block, if the message would be accepted;
- `MsgConfirmName` from the registration's destination address, up to 10 per address per block.

A transaction that doesn't qualify pays the normal fee. `MsgBridgeOut` always pays a fee. Price-feed votes of
[`x/oracle/data`](oracle.md) are not exempt.

### Bridge duty and oracle slashing

Every finalized deposit and withdrawal payout is a bridge-duty opportunity for the validators that were bonded when
it finalized. The module reports who attested to the parent [`x/oracle`](oracle.md) slashing engine.

From v0.0.9, the report waits `bridge_grace_blocks` (an `x/oracle` parameter, `100` blocks, ~10 minutes) after the
event finalizes: an attestation submitted within that grace period, after the 2/3 threshold was already crossed,
counts as a hit. Before v0.0.9 only attestations recorded by the block in which the event finalized counted, so a
validator one block late was scored a miss. The v0.0.9 upgrade still has to pass governance (it will be proposed as
proposal #3).

### Fee split and burn

The module owns two module accounts (`x/oracle/bridge/types/keys.go`):

- `bridge_reward` collects bridge fees;
- `steemblackhole` is the chain's only burn point. Its whole balance is burned every EndBlock.

In BeginBlock, before x/distribution pays out, `SplitFees` divides the ordinary transaction fees collected in
`fee_collector`, per denomination:

| Share | Destination |
| --- | --- |
| 25% | community pool |
| 25% | `steemblackhole` (burned at the end of the block) |
| ~50% (the rest, including rounding) | stays in `fee_collector` and is paid to stakers |

Then it moves the whole `bridge_reward` balance into `fee_collector`, so bridge fees go **100% to stakers** (at each
validator's commission). x/distribution's `community_tax` is 0, so the stakers' share isn't taxed again.

Every module account is blocked from receiving funds in x/bank.

## State

State is stored with `cosmossdk.io/collections` under the `steembridge` store key.

| Object | Description |
| --- | --- |
| `Params` | Module parameters |
| `Deposit` (by id) | One record per Steem transfer to the gateway, with its confirmations and status |
| Deposit indexes | By Steem `(txid, op_index)`, by status, confirmations by validator, votes per fact set |
| `Withdrawal` (by id) | One record per bridge-out, with payout confirmations and status |
| Withdrawal indexes | By status, confirmations by validator, payout votes |
| `NameRegistration` (by id) | One record per registration transfer |
| Name indexes | By `(txid, op_index)`, by status, by Steem account, awaiting by destination |
| `NameRecord` | Active links, by Steem account and by address |
| `BridgeTotals` | Total minted and burned, for `asteem` and `asbd` |
| Fee-exemption counters | Per-block free attestation and confirmation counts |
| Bridge duty queue | Finalized events waiting for their grace period, and the validators that owe them |

### Deposit

```protobuf
enum DepositStatus {
  DEPOSIT_STATUS_PENDING = 0;
  DEPOSIT_STATUS_MINTED = 1;
  DEPOSIT_STATUS_UNCLAIMABLE = 2;
  DEPOSIT_STATUS_EXPIRED = 3;
}

message Deposit {
  uint64 id = 1;
  string txid = 2;
  uint32 op_index = 3;
  uint64 steem_block = 4;
  string steem_timestamp = 5;
  string steem_sender = 6;
  string gateway_account = 7;
  uint64 amount_millisteem = 8;
  string memo = 9;
  string derived_destination = 10;
  DestinationType destination_type = 11; // NONE, COSMOS (steem1…) or EVM (0x…)
  DepositStatus status = 12;
  bool minted = 13;
  uint64 minted_at = 14;
  string mint_tx_hash = 15;
  uint64 created_at = 16;
  repeated Confirmation validator_confirmations = 17;
  BridgeAsset asset = 18; // BRIDGE_ASSET_STEEM or BRIDGE_ASSET_SBD
}
```

### Withdrawal

```protobuf
enum WithdrawalStatus {
  WITHDRAWAL_STATUS_REQUESTED = 0;
  WITHDRAWAL_STATUS_PROCESSED = 1;
  WITHDRAWAL_STATUS_REFUNDED = 2;
}

message Withdrawal {
  uint64 id = 1;
  string sender = 2;
  string destination_steem_account = 3;
  string amount_asteem = 4;
  uint64 amount_millisteem = 5; // net amount paid on Steem
  string memo = 6;
  string burn_tx_hash = 7;
  WithdrawalStatus status = 8;
  uint64 created_at = 9;
  BridgeAsset asset = 10;
  uint64 fee_millisteem = 11;
  string steem_payout_txid = 12;
  uint32 payout_op_index = 13;
  uint64 processed_at = 14;
  repeated Confirmation validator_confirmations = 15;
  uint64 refunded_at = 16;
}
```

### NameRegistration and NameRecord

```protobuf
enum NameRegistrationStatus {
  NAME_REGISTRATION_STATUS_PENDING = 0;
  NAME_REGISTRATION_STATUS_AWAITING_CONFIRMATION = 1;
  NAME_REGISTRATION_STATUS_ACTIVE = 2;
  NAME_REGISTRATION_STATUS_UNCLAIMABLE = 3;
  NAME_REGISTRATION_STATUS_EXPIRED = 4;
  NAME_REGISTRATION_STATUS_SUPERSEDED = 5;
}

message NameRecord {
  string steem_account = 1;
  string address = 2;
  uint64 registration_id = 3;
  uint64 linked_at = 4;
}
```

### Genesis State

The genesis state holds the parameters, the deposit, withdrawal and name registration lists with their counters,
the active name links, and the total minted and burned `asteem`. The mainnet genesis sets `relayer_start_block` and
`relayer_start_block_id` to the Steem block the chain is anchored to.

## Messages

| Message | Signer | Description |
| --- | --- | --- |
| `MsgAttestDeposit` | bonded validator (`validator`, account address) | Attest a Steem transfer to the gateway: `txid`, `op_index`, `steem_block`, `steem_timestamp`, `steem_sender`, `gateway_account`, `amount_millisteem`, `memo`, `asset` |
| `MsgBridgeOut` | any account (`sender`) | Burn `amount_asteem` of `asset` and request a payout to `destination_steem_account` with `memo` |
| `MsgAttestWithdrawalPayout` | bonded validator | Attest the Steem payout of `withdrawal_id`: `steem_txid`, `op_index`, `steem_block`, `steem_timestamp`, `amount_millisteem`, `asset`, `destination_steem_account`, `memo` |
| `MsgSubmitNameRegistration` | bonded validator | Attest a name registration transfer: `txid`, `op_index`, `steem_block`, `steem_timestamp`, `steem_account`, `gateway_account`, `amount_millisteem`, `memo` |
| `MsgConfirmName` | the registration's destination (`confirmer`) | Accept `registration_id` and activate the link |
| `MsgUpdateParams` | gov module account | Replace the module parameters (governance proposal) |

`gateway_account` in attestations must be `svm.bank`.

### Precompile

The steembridge precompile at `0x0000000000000000000000000000000000000900` exposes `confirmName`, `bridgeOut`
(STEEM), `resolveName`, `namesOf` and `awaitingRegistrationIds` to contracts and wallets. See the
[steembridge precompile](/develop/smart-contracts/precompiles/steembridge).

## Begin Block

`SplitFees` runs before x/distribution's BeginBlocker (see [Fee split and burn](#fee-split-and-burn)).

## End Block

In order:

1. `FlushBridgeDuty`: opens the grace period of the bridge events that finalized in this block, and reports every
   event whose grace period ends at this height to `x/oracle`. This runs before the `x/oracle` EndBlocker, which is
   ordered last and evaluates the slash window.
2. `ExpireDeposits`: marks `PENDING` deposits older than `deposit_timeout_blocks` as `EXPIRED` and frees their
   Steem transaction for a fresh attestation.
3. `ExpireNameRegistrations`: expires registrations whose current phase is older than `name_pending_timeout_blocks`.
4. `RefundExpiredWithdrawals`: refunds `REQUESTED` withdrawals older than `withdrawal_timeout_blocks`. Refunds are
   counted as minted in the bridge totals.
5. `SweepBlackHole`: burns the whole balance of `steemblackhole`: bridge-out amounts, the 25% fee burn, and anything
   else sent there.

Each expiry and refund sweep looks at no more than 1,000 of the oldest open records per block.

## Events

| Type | When |
| --- | --- |
| `deposit_created` | First attestation of a deposit |
| `deposit_confirmed` | A validator confirmed a deposit (`confirmed_ratio`) |
| `deposit_confirmation_mismatch` | An attestation's facts differ from the stored ones |
| `deposit_minted` | Deposit credited (`deposit_id`, `destination`, `amount`, `asset`) |
| `deposit_unclaimable` | Threshold reached but no valid destination or amount out of range |
| `deposit_expired` | Pending deposit expired (`deposit_id`, `txid`, `op_index`) |
| `withdrawal_created`, `withdrawal_burned` | Bridge-out accepted |
| `withdrawal_confirmed` | A validator attested a payout |
| `withdrawal_payout_mismatch`, `withdrawal_payout_asset_mismatch` | Payout facts don't match the withdrawal |
| `withdrawal_processed` | Payout reached the threshold |
| `withdrawal_refunded` | Automatic refund (`withdrawal_id`, `destination`, `amount`) |
| `withdrawal_payout_attested_after_refund` | Payout attested for an already refunded withdrawal |
| `name_registration_created`, `name_registration_confirmed`, `name_registration_mismatch` | Name attestations |
| `name_registration_awaiting` | Registration reached the threshold |
| `name_registration_unclaimable`, `name_registration_expired` | Registration failed or expired |
| `name_linked`, `name_superseded` | Link activated, old link replaced |
| `parameters_updated` | Parameters changed by governance |

## Parameters

| Key | Type | Mainnet value | Description |
| --- | --- | --- | --- |
| `bridge_enabled` | bool | `true` | Accept deposit attestations |
| `bridge_out_enabled` | bool | `true` | Accept bridge-outs |
| `gateway_account` | string | `svm.bank` | Display only; consensus uses the constant `svm.bank` |
| `bridge_confirmation_threshold` | sdk.Dec | `0.666666666666666667` | Share of bonded tokens needed to resolve an event |
| `minimum_bridge_amount` | uint64 | `0` | Minimum amount in millisteem (0 = none) |
| `maximum_bridge_amount` | uint64 | `0` | Maximum deposit in millisteem (0 = none) |
| `deposit_timeout_blocks` | uint64 | `50400` | Blocks before a pending deposit expires (~3.5 days) |
| `name_service_enabled` | bool | `true` | Accept name registrations; also turns the validator identity gate on |
| `name_registration_min_millisteem` | uint64 | `1` | Minimum registration transfer (0.001 STEEM) |
| `name_pending_timeout_blocks` | uint64 | `50400` | Blocks per registration phase before it expires |
| `relayer_start_block` | uint64 | `111044119` | Steem anchor block: earlier blocks are rejected |
| `relayer_start_block_id` | string | `069e6617b6e0a2a376757a727428b1712f710fc6` | Block ID of the anchor block |
| `bridge_fee_bps` | uint32 | `25` | Bridge fee in basis points (0.25%) |
| `withdrawal_timeout_blocks` | uint64 | `50400` | Blocks before an unpaid withdrawal is refunded |

Live values: `steemvmd q steembridge params` or
[`https://api.steemvmscan.com/steemvm/steembridge/v1/params`](https://api.steemvmscan.com/steemvm/steembridge/v1/params).

## Errors

| Code | Error |
| --- | --- |
| 1100 | expected gov account as only signer for proposal message |
| 1101 | bridge is disabled |
| 1102 | bridge out is disabled |
| 1103 | gateway account does not match module params |
| 1104 | deposit already minted |
| 1105 | deposit submission does not match pending deposit |
| 1106 | signer is not a currently bonded validator |
| 1107 | validator has already confirmed this deposit |
| 1108 | invalid steem account name |
| 1109 | invalid amount |
| 1110 | too many free deposit confirmations submitted by this validator this block |
| 1111–1118 | name service: disabled, already resolved, mismatch, not found, not awaiting confirmation, signer is not the destination, below the minimum, too many free confirmations |
| 1119–1123 | withdrawals: not found, already processed, duplicate attestation, payout mismatch, already refunded |
| 1124 | steem block is before this chain's steem anchor (`relayer_start_block`) |
| 1125 | bridge-out would exceed what was bridged in |

## Client

### CLI

| Command | Description |
| --- | --- |
| `steemvmd tx steembridge bridge-out [destination-steem-account] [amount-asteem] [memo] [asset]` | Bridge out; `asset` is `BRIDGE_ASSET_STEEM` or `BRIDGE_ASSET_SBD`, the amount in the asset's base denom (`asteem` or `asbd`) |
| `steemvmd tx steembridge confirm-name [registration-id]` | Confirm a name registration |
| `steemvmd tx steembridge attest-deposit …` | Validator attestation (normally sent by the oracle client) |
| `steemvmd tx steembridge attest-withdrawal-payout …` | Validator attestation |
| `steemvmd tx steembridge submit-name-registration …` | Validator attestation |
| `steemvmd q steembridge params` | Parameters |
| `steemvmd q steembridge bridge-statistics` | Totals minted, burned and outstanding |
| `steemvmd q steembridge deposit-by-txid [txid] [op-index]` | Find a deposit by its Steem transaction |
| `steemvmd q steembridge get-withdrawal [id]` | A withdrawal and its status |
| `steemvmd q steembridge requested-withdrawals` | Withdrawals waiting for payout |
| `steemvmd q steembridge resolve-name [steem-account]` | Address linked to a Steem username |
| `steemvmd q steembridge names-by-address [address]` | Names linked to an address |
| `steemvmd q steembridge awaiting-name-registrations-by-destination [address]` | Registrations an address can confirm |
| `steemvmd q steembridge validator-identity [validator-address]` | Steem identity of a validator |

The full list, with every argument, is in
[`docs/CLI_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/CLI_REFERENCE.md)
and [`Instructions/ORACLE_COMMANDS.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/ORACLE_COMMANDS.md).

### gRPC and REST

The `steemvm.steembridge.v1.Query` service is served under `/steemvm/steembridge/v1/`:

| Query | REST endpoint |
| --- | --- |
| `Params` | `/steemvm/steembridge/v1/params` |
| `GetDeposit` / `ListDeposit` | `/steemvm/steembridge/v1/deposit/{id}` / `/steemvm/steembridge/v1/deposit` |
| `PendingDeposits` / `MintedDeposits` | `/steemvm/steembridge/v1/pending_deposits` / `…/minted_deposits` |
| `DepositByTxid` | `/steemvm/steembridge/v1/deposit_by_txid/{txid}/{op_index}` |
| `GetWithdrawal` / `ListWithdrawal` | `/steemvm/steembridge/v1/withdrawal/{id}` / `/steemvm/steembridge/v1/withdrawal` |
| `RequestedWithdrawals` / `ProcessedWithdrawals` | `…/requested_withdrawals` / `…/processed_withdrawals` |
| `BridgeStatistics` | `/steemvm/steembridge/v1/bridge_statistics` |
| `ResolveName` | `/steemvm/steembridge/v1/name/{steem_account}` |
| `NamesByAddress` | `/steemvm/steembridge/v1/names_by_address/{address}` |
| `NameRegistration` / `NameRegistrationByTxid` | `…/name_registration/{id}` / `…/name_registration_by_txid/{txid}/{op_index}` |
| `NameRegistrationsByAccount` | `/steemvm/steembridge/v1/name_registrations_by_account/{steem_account}` |
| `PendingNameRegistrations` / `AwaitingNameRegistrations` | `…/pending_name_registrations` / `…/awaiting_name_registrations` |
| `AwaitingNameRegistrationsByDestination` | `…/awaiting_name_registrations_by_destination/{address}` |
| `ValidatorIdentity` | `/steemvm/steembridge/v1/validator_identity/{validator_address}` |

`bridge_statistics` returns `total_minted_asteem`, `total_burned_asteem` and `net_outstanding`. `net_outstanding` is
what `@svm.bank` owes, not the `asteem` bank supply: the supply is lower, because slashing and the 25% fee burn
destroy STEEM on SteemVM while its backing stays in `@svm.bank`.
