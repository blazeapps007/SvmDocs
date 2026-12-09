# `steembridge`

## Abstract

This document specifies SteemVM's `steembridge` module. Its Go code lives in `x/oracle/bridge` (import path
`steemvm/x/oracle/bridge`), but its on-chain module name and store key are `steembridge` and its protobuf package is
`steemvm.steembridge.v1`. The code was moved from `x/steembridge` in release v0.0.3; the module name, store key and
type URLs stayed the same, so the move changed no state.

The module connects SteemVM to the Steem blockchain. It handles:

- **bridge-in (deposits)**: STEEM or SBD sent on Steem to the gateway account `@svm.bank` is credited on SteemVM as
  `asteem` or `asbd`;
- **bridge-out (withdrawals)**: `asteem` or `asbd` burned on SteemVM is paid out on Steem from `@svm.bank`, or refunded
  automatically if it isn't paid in time;
- **bridge statistics**: totals bridged in and out;
- the chain's **fee split** and its only **burn point** (see also [Fees, burn and supply](../fees-and-burn.md)).

The Steem name service and validator identity are documented separately, in [SvmNS](svmns.md). They share this
module's code, gateway, parameters and attestation quorum, but not its lifecycle.

The bridge is **attestation-based**, not a light client. Bonded validators each watch Steem with their
[oracle client](/validate/oracle) and submit attestations; an event takes effect when attestations from
validators holding at least 2/3 of the bonded stake agree on the same facts. The gateway account is a constant in
the code, `svm.bank` (`types.GatewayAccount`), and can't be changed by governance.

STEEM has no inflation on SteemVM: every STEEM in circulation was bridged in from Steem (including the genesis
allocation of 414 STEEM, funded on Steem before launch).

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

Each bridge event (a deposit, a withdrawal payout or, for [SvmNS](svmns.md), a name registration) is identified on
Steem by its transaction ID and operation index, `(txid, op_index)`. A bonded validator's oracle submits the facts it
observed: block, timestamp, sender or account, gateway, amount, asset, memo. Only currently bonded validators can
attest (`ErrNotBondedValidator`), and each validator records at most one attestation per event.

Attestations are tallied **per fact set**. The module hashes the observed facts and records, for every distinct
fact set, which validators reported it. The event resolves the first time one fact set is backed by at least
`bridge_confirmation_threshold` (`0.666666666666666667`) of the bonded stake. Because each validator votes once, two
fact sets can never both reach 2/3. A minority reporting wrong facts can neither block nor redirect the majority:
the facts of the winning set replace whatever the first attester wrote.

The power behind a fact set is recomputed **live** on every attestation: the bonded tokens of the validators that
reported it and are still bonded, divided by the total bonded tokens at that moment. A validator that unbonds after
attesting no longer counts.

Attestations keep being recorded after an event has resolved, so the record shows every validator that attested.
They change nothing else: a deposit is credited once, a withdrawal is marked paid once. A repeated attestation by the
same validator, or a payout attestation naming a different Steem transaction than the one a processed withdrawal
recorded, is a no-op that still succeeds, so validators racing each other don't produce failed transactions.

Attestations for Steem blocks before the chain's anchor, `relayer_start_block` (`111044119`), are rejected
(`ErrSteemBlockBeforeAnchor`), both in the message server and in the ante handler's fee-exemption check, so nothing
from before the launch can be credited. Oracle clients also check `relayer_start_block_id` against their Steem node.

### Amounts

Steem amounts have 3 decimals; SteemVM amounts have 18. Attestations carry Steem's integer unit (millisteem, or
millisbd for SBD), and the module converts with a factor of `10^15` (`types.MillisteemToAsteemFactor`):
`1.000 STEEM = 1000 millisteem = 10^18 asteem`. SBD uses the same factor (`asbd`, 18 decimals).

### Bridge fee

Deposits and bridge-outs pay a fee of `bridge_fee_bps` basis points: 25, which is 0.25%. The fee is computed in
whole millisteem (`fee = gross × bps / 10000`, integer division) and **rounds down**, the remainder staying with the
user: `100.000 STEEM` bridged in credits `99.750 STEEM`, and `1.000 SBD` credits `0.998 SBD` (the fee of 2.5 millisbd
rounds down to 2). The fee goes to the `bridge_reward` module account and is paid **100% to stakers** (see
[Fee split and burn](#fee-split-and-burn)). Name registrations pay no fee.

### Deposits (bridge-in)

1. A user sends STEEM or SBD on Steem to `@svm.bank` with a memo naming the destination (see
   [Memo formats](#memo-formats)).
2. Each validator's oracle submits `MsgAttestDeposit` with the transfer's facts. The first one creates a `Deposit`
   record in status `PENDING`.
3. When one fact set reaches the threshold, the module derives the destination from the memo, in consensus, and:
   - mints the gross amount into the `steemblackhole` module account and, in the same transaction, sends the net
     amount to the destination and the fee to `bridge_reward`, then marks the deposit `MINTED`. The gross amount is
     added to the asset's "minted" total;
   - or, if the memo names no valid address or the amount is outside `minimum_bridge_amount` and
     `maximum_bridge_amount` (0 = no limit), marks it `UNCLAIMABLE` and credits nothing.
4. A deposit still `PENDING` more than `deposit_timeout_blocks` (`50400`, ~3.5 days) after it was created becomes
   `EXPIRED`. Its confirmations and fact votes are cleared, and the `(txid, op_index)` key is freed, so the same Steem
   transfer can be attested again from scratch. The expired record is kept for audit.

#### Memo formats

The destination is derived by `types.DeriveDestination`, the same function the oracle clients use to decide whether
a transfer is worth attesting. After trimming whitespace and one optional prefix token, `svm-deposit` or
`svm-register` followed by a space or tab, the memo must be exactly one of:

| Memo | Destination type | Example |
| --- | --- | --- |
| a bech32 account address with the `steem` prefix | `DESTINATION_TYPE_COSMOS` | `svm-deposit steem1…` |
| `0x` followed by 40 hex digits, any case | `DESTINATION_TYPE_EVM` | `0x…` |

A `0x…` memo and a `steem1…` memo for the same 20 bytes credit the same account. Anything else, including an empty
memo, makes the deposit `UNCLAIMABLE`.

### Withdrawals (bridge-out)

1. A user sends `MsgBridgeOut` (or calls `bridgeOut` on the [steembridge precompile](#precompile)) with a Steem
   destination account, an amount in `asteem` or `asbd`, a memo and the asset.
2. The module checks the request (see [guards](#bridge-out-guards)). It moves the net amount to `steemblackhole`,
   which is burned at the end of the block, and the fee to `bridge_reward`, adds the net amount to the asset's
   "burned" total, and writes an immutable `Withdrawal` record with status `REQUESTED`. The record stores the net
   amount (`amount_millisteem`) and the fee (`fee_millisteem`) separately.
3. The chain itself sends nothing on Steem. The validators' oracle clients jointly sign one Steem transaction from
   the `@svm.bank` multisig: a transfer to the destination carrying the user's memo, plus a `custom_json` naming the
   withdrawal. See [svm.bank multisig](/validate/svm-bank-multisig).
4. Validators attest the payout with `MsgAttestWithdrawalPayout`. The amount, asset, recipient and memo they observed
   on Steem must equal the withdrawal's; an attestation that doesn't match is not counted and emits
   `withdrawal_payout_asset_mismatch`. Payout attestations are tallied per payout candidate, the Steem
   `(steem_txid, op_index)` reported. When one candidate reaches the threshold, the withdrawal becomes `PROCESSED`
   and records that payout transaction.
5. **Automatic refund.** A withdrawal still `REQUESTED` more than `withdrawal_timeout_blocks` (`50400`, ~3.5 days)
   after it was created is refunded in EndBlock: the net amount is minted into `steemblackhole` and sent back to the
   sender, the withdrawal becomes `REFUNDED`, and the refunded amount is added to the asset's "minted" total. No
   attestation, gateway action or governance vote is needed. The bridge fee is not refunded.

The refund is a deliberate trade-off: a payout that still lands on Steem after the refund would pay the user twice.
The chain never pays a refunded withdrawal again: a late payout attestation on a `REFUNDED` withdrawal changes
nothing and only emits `withdrawal_payout_attested_after_refund`, so it is visible in an audit.

Bridging out to the Steem account `null` is an ordinary withdrawal; Steem destroys transfers to `@null`, so it is a
provable burn.

#### Bridge-out guards

A bridge-out is refused if:

- `bridge_out_enabled` is off (`ErrBridgeOutDisabled`, 1102);
- the destination isn't a valid Steem account name (3 to 16 characters, Steem's naming rules), or is the gateway
  `svm.bank` itself, because a payout to the gateway would read as a new deposit (`ErrInvalidSteemAccount`, 1108);
- the memo is longer than 256 bytes, isn't valid UTF-8 or contains control characters (an empty memo is allowed);
- the amount isn't positive, isn't a whole multiple of `10^15` (one millisteem), or is below `minimum_bridge_amount`
  (`ErrInvalidAmount`, 1109). `maximum_bridge_amount` applies to deposits only;
- the asset's total bridged out plus this net amount would exceed its total bridged in (`ErrExceedsBridgedAmount`,
  1125). "Bridged in" includes the genesis allocation and refunds. This keeps the chain from ever owing more STEEM or
  SBD than `@svm.bank` received, whatever else happens on chain (a mistaken allocation, inflation switched on by
  governance, a minting bug).

These checks run in the message server as well as in `ValidateBasic`, because the precompile calls the message
server directly, without the ante handler.

### Fee exemption

Validator duties ride free. SteemVM's Cosmos [ante handler](ante.md) skips the fee (the minimum gas price check, the
tx-size gas and the fee deduction) for a transaction whose every message qualifies:

- `MsgAttestDeposit`, `MsgAttestWithdrawalPayout` and `MsgSubmitNameRegistration`, signed by a currently bonded
  validator, that the keeper would accept (or that would be a harmless duplicate), within a budget of **100 free
  attestations per validator per block**, shared by the three message types;
- `MsgConfirmName` from the registration's destination address, up to 10 per address per block (see
  [SvmNS](svmns.md#fee-exemption)).

A transaction that doesn't qualify pays the normal fee; nothing is rejected for lack of exemption. `MsgBridgeOut`
always pays a fee. Price-feed votes of [`x/oracle/data`](oracle.md) are not exempt.

### Bridge duty and oracle slashing

Every finalized deposit and withdrawal payout is a bridge-duty opportunity for the validators that were bonded when
it finalized. The module reports who attested to the parent [`x/oracle`](oracle.md) slashing engine.

From the v0.0.9 upgrade, the report waits `bridge_grace_blocks` (an `x/oracle` parameter, `100` blocks, ~10 minutes)
after the event finalizes:

1. In the block in which an event finalizes, it is queued (`duty/queue/`).
2. In that block's EndBlock, `FlushBridgeDuty` moves it to the pending set with a due height of the current height
   plus `bridge_grace_blocks`, and snapshots the bonded validators as the ones that owe it (`duty/eligible/`). A
   validator that bonds during the grace period isn't charged for an event it could not have attested.
3. At the due height, the event is reported once, with every attestation recorded by then: a validator that attested
   counts as a hit, the others as misses. A validator must still be bonded at that height to be scored.

An attestation submitted within the grace period, after the 2/3 threshold was already crossed, therefore counts.
Before v0.0.9 only attestations recorded by the block in which the event finalized counted, so a validator one block
late was scored a miss. The v0.0.9 upgrade still has to pass governance (proposal #3). Pending duty events are not
exported to genesis: an export drops them, which charges nobody.

Name registrations are not bridge-duty events.

### Fee split and burn

The module owns two module accounts (`x/oracle/bridge/types/keys.go`):

- `bridge_reward` collects bridge fees;
- `steemblackhole` is the chain's only burn point. Its whole balance is burned every EndBlock, together with
  whatever the public burn address `0x…dEaD` holds (from v0.0.9, see
  [Fees and burn](../fees-and-burn.md#burning-steem-yourself)).

In BeginBlock, before x/distribution pays out, `SplitFees` divides the ordinary transaction fees collected in
`fee_collector`, per denomination:

| Share | Destination |
| --- | --- |
| 25% (`amount / 4`, rounded down) | community pool |
| 25% (`amount / 4`, rounded down) | `steemblackhole` (burned at the end of the block) |
| ~50% (the rest, including rounding) | stays in `fee_collector` and is paid to stakers |

Then it moves the whole `bridge_reward` balance into `fee_collector`, so bridge fees go **100% to stakers** (at each
validator's commission). x/distribution's `community_tax` is 0, so the stakers' share isn't taxed again. See
[Fees, burn and supply](../fees-and-burn.md) for the full picture.

Every module account is blocked from receiving funds in x/bank.

## State

State is stored with `cosmossdk.io/collections` under the `steembridge` store key.

| Object | Key prefix | Description |
| --- | --- | --- |
| `Params` | `p_steembridge` | Module parameters |
| `Deposit` | `deposit/value/`, counter `deposit/count/` | One record per Steem transfer to the gateway, with its confirmations and status |
| Deposit indexes | `deposit/by_txid/`, `deposit/by_status/`, `deposit/confirmed_by/`, `deposit/facts_vote/` | By `(txid, op_index)`, by status, who attested, votes per fact set |
| `Withdrawal` | `withdrawal/value/`, counter `withdrawal/count/` | One record per bridge-out, with payout confirmations and status |
| Withdrawal indexes | `withdrawal/by_status/`, `withdrawal/confirmed_by/`, `withdrawal/payout_vote/` | By status, who attested, votes per payout candidate |
| `BridgeTotals` | `stats/totals` | Total minted and burned, for `asteem` and `asbd` |
| Free attestation counter | `ante/free_deposit_counter/` | Per-validator count of fee-exempt attestations in the current block |
| Free confirmation counter | `ante/free_confirm_counter/` | Per-address count of fee-exempt name confirmations in the current block |
| Bridge duty | `duty/queue/`, `duty/pending/`, `duty/eligible/` | Events finalized this block, events in their grace period, validators that owe them |
| Name service | `name/…` | See [SvmNS](svmns.md#state) |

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
  uint64 amount_millisteem = 8; // gross amount sent on Steem
  string memo = 9;
  string derived_destination = 10;
  DestinationType destination_type = 11; // NONE, COSMOS (steem1…) or EVM (0x…)
  DepositStatus status = 12;
  bool minted = 13;
  uint64 minted_at = 14;      // SteemVM height
  string mint_tx_hash = 15;   // sha256 of the transaction that crossed the threshold
  uint64 created_at = 16;     // SteemVM height of the first attestation
  repeated Confirmation validator_confirmations = 17; // valoper address + block time
  BridgeAsset asset = 18;     // BRIDGE_ASSET_STEEM or BRIDGE_ASSET_SBD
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
  string amount_asteem = 4;     // gross amount the user sent, in the asset's base denom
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

### Genesis State

The genesis state holds the parameters, the deposit and withdrawal lists with their counters, the name
registrations and active name links (see [SvmNS](svmns.md)), and the total minted and burned `asteem`. The mainnet
genesis sets `relayer_start_block` and `relayer_start_block_id` to the Steem block the chain is anchored to,
`total_minted_asteem` to the 414 STEEM genesis allocation, and one active name link (`blaze.apps`) for the genesis
validator.

## Messages

| Message | Signer | Description |
| --- | --- | --- |
| `MsgAttestDeposit` | bonded validator (`validator`, its `steem1…` account address) | Attest a Steem transfer to the gateway: `txid`, `op_index`, `steem_block`, `steem_timestamp`, `steem_sender`, `gateway_account`, `amount_millisteem`, `memo`, `asset` |
| `MsgBridgeOut` | any account (`sender`) | Burn `amount_asteem` of `asset` and request a payout to `destination_steem_account` with `memo` |
| `MsgAttestWithdrawalPayout` | bonded validator | Attest the Steem payout of `withdrawal_id`: `steem_txid`, `op_index`, `steem_block`, `steem_timestamp`, `amount_millisteem`, `asset`, `destination_steem_account`, `memo` |
| `MsgUpdateParams` | gov module account | Replace the module parameters (governance proposal) |

`gateway_account` in attestations must be `svm.bank` (`ErrInvalidGatewayAccount` otherwise). Attestation fields are
bounded: memos at 2048 bytes (Steem's own limit) and valid UTF-8, timestamps at 64 bytes. The name service messages
`MsgSubmitNameRegistration` and `MsgConfirmName` are listed in [SvmNS](svmns.md#messages).

### Precompile

The steembridge precompile at `0x0000000000000000000000000000000000000900` exposes `bridgeOut` (STEEM) to
contracts and wallets, plus the name functions `confirmName`, `resolveName`, `namesOf` and `awaitingRegistrationIds`
for [SvmNS](svmns.md). It calls the same message server, so the same guards apply. See the
[steembridge precompile](/develop/smart-contracts/precompiles/steembridge).

## Begin Block

`SplitFees` runs before x/distribution's BeginBlocker (see [Fee split and burn](#fee-split-and-burn)). The
BeginBlock order is `mint`, `steembridge`, `distribution`, `slashing`, `evidence`, `staking`, … (`app/app_config.go`).

## End Block

The `steembridge` EndBlocker runs after the cosmos/evm modules and before `oracledata` and `oracle`. In order:

1. `FlushBridgeDuty`: opens the grace period of the bridge events that finalized in this block, and reports every
   event whose grace period ends at this height to `x/oracle`. This runs before the `x/oracle` EndBlocker, which is
   ordered last and evaluates the slash window.
2. `ExpireDeposits`: marks `PENDING` deposits older than `deposit_timeout_blocks` as `EXPIRED` and frees their
   Steem transaction for a fresh attestation.
3. `ExpireNameRegistrations`: expires name registrations ([SvmNS](svmns.md#end-block)).
4. `RefundExpiredWithdrawals`: refunds `REQUESTED` withdrawals older than `withdrawal_timeout_blocks`. Refunds are
   counted as minted in the bridge totals. Skipped while `withdrawal_timeout_blocks` is 0.
5. `SweepBlackHole`: moves everything the burn address `0x000000000000000000000000000000000000dEaD` holds into
   `steemblackhole` (from v0.0.9; emits `burn_address_swept`), then burns the whole balance of `steemblackhole`:
   bridge-out amounts, the 25% fee burn and the burn address's coins. If the move fails, it is logged and retried next
   block; it never halts the chain.

Each expiry and refund sweep looks at no more than 1,000 of the oldest open records per block
(`MaxExpirySweepPerBlock`). Records are ordered by ID, which is creation order, so anything not reached is newer and
not yet due.

## Events

| Type | Attributes | When |
| --- | --- | --- |
| `deposit_created` | `deposit_id`, `txid`, `op_index`, `asset` | First attestation of a deposit |
| `deposit_confirmed` | `deposit_id`, `validator`, `confirmed_ratio` | A validator's attestation was recorded; the ratio is the live power behind its fact set |
| `deposit_confirmation_mismatch` | `deposit_id`, `stored_…` and `submitted_…` block, timestamp, sender, gateway, amount and memo | An attestation's facts differ from the record's current facts (it still counts for its own fact set) |
| `deposit_minted` | `deposit_id`, `destination`, `amount` (net), `asset` | Deposit credited |
| `deposit_unclaimable` | `deposit_id` | Threshold reached but no valid destination or amount out of range |
| `deposit_expired` | `deposit_id`, `txid`, `op_index` | Pending deposit expired |
| `withdrawal_created` | `withdrawal_id`, `destination`, `amount` (net), `asset` | Bridge-out accepted |
| `withdrawal_burned` | `withdrawal_id`, `amount` (net), `asset` | Emitted with `withdrawal_created` |
| `withdrawal_confirmed` | `withdrawal_id`, `validator`, `steem_txid`, `confirmed_ratio` | A validator's payout attestation was recorded |
| `withdrawal_payout_asset_mismatch` | `withdrawal_id`, `validator`, stored and submitted amount, asset, destination and memo | Payout facts don't match the withdrawal; not counted |
| `withdrawal_processed` | `withdrawal_id`, `steem_txid` | Payout reached the threshold |
| `withdrawal_refunded` | `withdrawal_id`, `destination` (the sender), `amount` | Automatic refund |
| `withdrawal_payout_attested_after_refund` | `withdrawal_id`, `validator`, `steem_txid` | Payout attested for an already refunded withdrawal |
| `parameters_updated` | | Parameters changed by governance |
| `burn_address_swept` | `amount` (all denoms) | EndBlock moved the burn address's balance into `steemblackhole` to be burned (from v0.0.9) |

The event type `withdrawal_payout_mismatch` is defined in `types/events.go` but no code emits it. Name service events
are listed in [SvmNS](svmns.md#events).

## Parameters

All parameters are set in genesis and changed only by governance, with `/steemvm.steembridge.v1.MsgUpdateParams`
(the whole set is replaced, so include every field). The defaults are those of `types.DefaultParams()`, used by
`steemvmd init`; mainnet's genesis overrides them.

| Key | Type | Default | Mainnet | Description |
| --- | --- | --- | --- | --- |
| `bridge_enabled` | bool | `false` | `true` | Accept deposit attestations |
| `bridge_out_enabled` | bool | `false` | `true` | Accept bridge-outs and payout attestations |
| `gateway_account` | string | `svm.bank` | `svm.bank` | Display only; consensus uses the constant `svm.bank` |
| `bridge_confirmation_threshold` | sdk.Dec | `0.666666666666666667` | `0.666666666666666667` | Share of bonded tokens needed to resolve an event |
| `minimum_bridge_amount` | uint64 | `0` | `0` | Minimum deposit or bridge-out in millisteem (0 = none) |
| `maximum_bridge_amount` | uint64 | `0` | `0` | Maximum deposit in millisteem (0 = none) |
| `deposit_timeout_blocks` | uint64 | `50400` | `50400` | Blocks before a pending deposit expires (~3.5 days) |
| `relayer_start_block` | uint64 | `0` | `111044119` | Steem anchor block: earlier blocks are rejected (0 = no anchor) |
| `relayer_start_block_id` | string | `""` | `069e6617b6e0a2a376757a727428b1712f710fc6` | Block ID of the anchor block |
| `bridge_fee_bps` | uint32 | `25` | `25` | Bridge fee in basis points (0.25%) |
| `withdrawal_timeout_blocks` | uint64 | `50400` | `50400` | Blocks before an unpaid withdrawal is refunded |

The name service parameters (`name_service_enabled`, `name_registration_min_millisteem`,
`name_pending_timeout_blocks`) are in the same parameter set and are listed in [SvmNS](svmns.md#parameters).

`Params.Validate` rejects a parameter set where:

- `bridge_confirmation_threshold` is not in the range (0, 1];
- `maximum_bridge_amount` is non-zero and below `minimum_bridge_amount`;
- `bridge_fee_bps` is above 10000;
- `bridge_out_enabled` is on and `withdrawal_timeout_blocks` is 0;
- `relayer_start_block_id` is set but isn't 40 lowercase hex characters, or its first 4 bytes aren't
  `relayer_start_block` (a Steem block ID starts with the block number), or `relayer_start_block` is 0;
- `gateway_account` is set and isn't a valid Steem account name.

Live values: `steemvmd q steembridge params` or
[`https://api.steemvmscan.com/steemvm/steembridge/v1/params`](https://api.steemvmscan.com/steemvm/steembridge/v1/params).

## Errors

| Code | Error | Notes |
| --- | --- | --- |
| 1100 | expected gov account as only signer for proposal message | `MsgUpdateParams` from another signer |
| 1101 | bridge is disabled | |
| 1102 | bridge out is disabled | Bridge-outs and payout attestations |
| 1103 | gateway account does not match module params | Attested gateway isn't `svm.bank` |
| 1104 | deposit already minted | Ante check only; the message server treats it as a no-op |
| 1105 | deposit submission does not match pending deposit | Registered, never returned (mismatches are tallied per fact set) |
| 1106 | signer is not a currently bonded validator | |
| 1107 | validator has already confirmed this deposit | Ante check only; a no-op in the message server |
| 1108 | invalid steem account name | Also returned for a bridge-out to `svm.bank` |
| 1109 | invalid amount | |
| 1110 | too many free deposit confirmations submitted by this validator this block | Registered, never returned: over the cap, the fee is charged instead |
| 1111–1118 | name service | See [SvmNS](svmns.md#errors) |
| 1119 | withdrawal not found | |
| 1120 | withdrawal already processed | Ante check only |
| 1121 | validator has already attested this withdrawal payout | Ante check only |
| 1122 | withdrawal payout attestation does not match the recorded payout facts | Ante check only; the message server emits `withdrawal_payout_asset_mismatch` |
| 1123 | withdrawal already refunded | Ante check only; the message server emits `withdrawal_payout_attested_after_refund` |
| 1124 | steem block is before this chain's steem anchor (`relayer_start_block`) | |
| 1125 | bridge-out would exceed what was bridged in | |

"Ante check only" errors decide whether an attestation rides free; the message itself succeeds as a no-op, so
validators racing each other don't produce failed transactions.

## Client

### CLI

Transactions (`steemvmd tx steembridge …`):

| Command | Description |
| --- | --- |
| `bridge-out [destination-steem-account] [amount-asteem] [memo] [asset]` | Bridge out. `asset` is `BRIDGE_ASSET_STEEM` or `BRIDGE_ASSET_SBD`; the amount is in that asset's base denom (`asteem` or `asbd`) despite the argument's name |
| `attest-deposit [txid] [op-index] [steem-block] [steem-timestamp] [steem-sender] [gateway-account] [amount-millisteem] [memo] [asset]` | Validator attestation of a deposit (normally sent by the oracle client) |
| `attest-withdrawal-payout [withdrawal-id] [steem-txid] [op-index] [steem-block] [steem-timestamp] [destination-steem-account] [memo] --amount-millisteem [amount] --asset [asset]` | Validator attestation of a payout |
| `submit-name-registration …`, `confirm-name [registration-id]` | Name service, see [SvmNS](svmns.md#cli) |

`MsgUpdateParams` has no CLI command: submit it in a [governance proposal](gov.md).

Bridge 10 STEEM out to the Steem account `alice` (amount in `asteem`):

```bash
steemvmd tx steembridge bridge-out alice 10000000000000000000 "my exchange memo" BRIDGE_ASSET_STEEM \
  --from mykey --chain-id SteemVM-Manaslu-81630 \
  --gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem
```

The user receives 9.975 STEEM on Steem: 0.025 STEEM is the bridge fee.

Queries (`steemvmd q steembridge …`):

| Command | Description |
| --- | --- |
| `params` | Parameters |
| `bridge-statistics` | Totals minted, burned and outstanding (STEEM) |
| `get-deposit [id]`, `list-deposit` | A deposit, all deposits |
| `pending-deposits`, `minted-deposits` | Deposits by status |
| `deposit-by-txid [txid] [op-index]` | Find a deposit by its Steem transaction |
| `get-withdrawal [id]`, `list-withdrawal` | A withdrawal and its status, all withdrawals |
| `requested-withdrawals`, `processed-withdrawals` | Withdrawals by status |

```bash
steemvmd q steembridge get-withdrawal 0 --node https://rpc.steemvmscan.com:443
```

Name service commands are listed in [SvmNS](svmns.md#cli). The full list, with every argument, is on the
[CLI commands](../steemvmd-cli/cli-commands.md#steemvm-module-commands) page and in the repository's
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

Name service queries are listed in [SvmNS](svmns.md#grpc-and-rest).

`bridge_statistics` returns `total_minted_asteem`, `total_burned_asteem` and `net_outstanding`, for STEEM only (the
SBD totals are kept in state for the bridge-out guard but not served by this query). `net_outstanding` is what
`@svm.bank` owes, not the `asteem` bank supply: the supply is lower, because slashing and the 25% fee burn destroy
STEEM on SteemVM while its backing stays in `@svm.bank`.
