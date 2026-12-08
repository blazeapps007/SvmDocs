# SvmNS (name service)

## Abstract

SvmNS is SteemVM's name service. It links a Steem username to a SteemVM address, and the Steem account itself is the
root of trust: a name is only ever created by a transfer that the Steem account signed on Steem. SvmNS is also how the
chain knows who its validators are, because every validator must hold an active name link.

SvmNS is documented separately from the [bridge](steembridge.md) because it is a separate service with its own
lifecycle, parameters, messages and queries. It shares the bridge's plumbing and nothing else: registrations travel to
the chain as transfers to the `@svm.bank` gateway, and validators' [oracle clients](/validate/oracle) attest them with
the same quorum rule. SvmNS never pays anything out of the gateway.

:::note
In release v0.0.9 the name service is still implemented inside the `x/oracle/bridge` Go package. That is why its
messages, queries, CLI commands and REST endpoints below carry the `steembridge` name. The service is specified here
as its own module so that it can be read, and later split out, independently.
:::

## Contents

1. **[Concepts](#concepts)**
2. **[State](#state)**
3. **[Messages](#messages)**
4. **[End Block](#end-block)**
5. **[Events](#events)**
6. **[Parameters](#parameters)**
7. **[Errors](#errors)**
8. **[Client](#client)**

## Concepts

### Registering a name

1. The Steem account sends at least `name_registration_min_millisteem` (`1`, which is 0.001 STEEM) to `@svm.bank` with
   the memo `svm-register <address>`, where the address is the SteemVM address to link.
2. Validators attest the transfer with `MsgSubmitNameRegistration`. When validators holding at least 2/3 of the
   bonded stake (`bridge_confirmation_threshold`) have attested the same facts, the registration becomes
   `AWAITING_CONFIRMATION`. The amount sent is credited to the address, with no fee, so the address can pay gas for the
   next step.
3. The address confirms with `MsgConfirmName` (or `confirmName` on the precompile). The link becomes `ACTIVE`:
   `steem-username → address`. If the username already had an active link, the old one is marked `SUPERSEDED`.

Confirmation by the address owner is what stops anyone from pointing a Steem name at an address they don't control.
A registration that stays in either phase for longer than `name_pending_timeout_blocks` (`50400`, about 3.5 days)
expires. The clock restarts when it reaches `AWAITING_CONFIRMATION`, so the address always gets the full window to
confirm.

Attestations for Steem blocks before the chain's anchor (`relayer_start_block`) are rejected, as for deposits. See
[Attestation and quorum](steembridge.md#attestation-and-quorum).

### Resolving a name

An address can hold several names, and a name links to one address at a time. Contracts resolve names on-chain with
`resolveName` and `namesOf` on the [steembridge precompile](/develop/smart-contracts/precompiles/steembridge). Clients
use the `ResolveName` and `NamesByAddress` queries.

### Validator identity

SteemVM has no anonymous validators. The chain wraps x/staking's message server (`app/stakinggate`) so that
`MsgCreateValidator` and `MsgEditValidator` are rejected unless the validator's `moniker` is an `ACTIVE` name link
owned by the operator's account. Until the v0.0.9 upgrade, `description.details` must also contain the Steem public
keys in the form `owner=STM…;active=STM…;posting=STM…`; from v0.0.9, `details` is free text.

The check applies on every route: direct transactions, ICA, governance and the EVM staking precompile. `authz`
can't carry these two messages at all: the ante handler refuses to grant or execute them through `MsgGrant` and
`MsgExec`. A `MsgEditValidator` that leaves the moniker unchanged passes; one that changes it must name another
active link owned by the operator. The check is skipped when `name_service_enabled` is off. Genesis validators skip
it, because the module's parameters aren't set yet when genesis transactions are delivered. See
[Staking and slashing](staking.md#validator-identity-gate) for how the gate is wired.

The `ValidatorIdentity` query returns a validator's Steem username (its moniker). It also returns the owner, active
and posting keys if the validator's `details` still carries them in the old `owner=STM…;active=STM…;posting=STM…`
form; otherwise they are empty.

### Fee exemption

Name messages follow the same fee rule as the bridge's validator duties (see
[Fee exemption](steembridge.md#fee-exemption) and the [ante handler](ante.md)). The Cosmos ante handler skips the
fee for:

- `MsgSubmitNameRegistration` from a bonded validator, if the message would be accepted (or would be a harmless
  duplicate), within the budget of 100 free attestations per validator per block that it shares with
  `MsgAttestDeposit` and `MsgAttestWithdrawalPayout`;
- `MsgConfirmName` from the registration's destination address, if the registration is awaiting confirmation, up to
  10 per address per block. The same `registration_id` twice in one transaction doesn't qualify.

A transaction that doesn't qualify pays the normal fee. Calling `confirmName` through the EVM precompile is an
Ethereum transaction and pays normal gas.

### Registration amount

Registrations pay no bridge fee and create no `Deposit` record. The registration transfer is real STEEM held in
`@svm.bank`, so the amount credited to the destination goes through the bridge's shared mint path and is backed 1:1,
like a deposit. Only deposits and withdrawal payouts are bridge-duty events for
[oracle slashing](oracle.md); name attestations are not.

## State

State is stored with `cosmossdk.io/collections` under the `steembridge` store key.

| Object | Key prefix | Description |
| --- | --- | --- |
| `NameRegistration` | `name/registration/value/`, counter `name/registration/count/` | One record per registration transfer, with its confirmations and status |
| By transaction | `name/registration/by_txid/` | `(txid, op_index)` → registration ID. Separate from the deposit index: the same Steem operation may be attested both as a deposit and as a registration |
| Attestations | `name/registration/confirmed_by/`, `name/registration/facts_vote/` | Who attested, and votes per fact set |
| By status | `name/registration/by_status/` | For status queries and expiry |
| By Steem account | `name/registration/by_account/` | Permanent history of every registration of a name |
| Awaiting by destination | `name/registration/awaiting_by_dest/` | Registrations an address can confirm |
| `NameRecord` | `name/active/by_name/`, index `name/active/by_address/` | Active links, by Steem account and by address |
| Free confirmation counter | `ante/free_confirm_counter/` | Per-address count of fee-exempt confirmations in the current block |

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

A `NameRegistration` carries the attested facts (`txid`, `op_index`, `steem_block`, `steem_timestamp`,
`steem_account`, `gateway_account`, `amount_millisteem`, `memo`), the derived destination and its type, the status,
the SteemVM heights `created_at`, `awaiting_since` and `confirmed_at`, the `confirm_tx_hash`, and the validator
confirmations.

The mainnet genesis contains one registration and one active link, `blaze.apps`, for the genesis validator.

## Messages

| Message | Signer | Description |
| --- | --- | --- |
| `MsgSubmitNameRegistration` | bonded validator (`validator`, its `steem1…` account address) | Attest a name registration transfer: `txid`, `op_index`, `steem_block`, `steem_timestamp`, `steem_account`, `gateway_account`, `amount_millisteem`, `memo` |
| `MsgConfirmName` | the registration's destination (`confirmer`) | Accept `registration_id` and activate the link |

`gateway_account` in attestations must be `svm.bank`. A registration below `name_registration_min_millisteem` is
rejected when it is attested (`ErrRegistrationBelowMinimum`), not only when it resolves. Name attestations are
tallied per fact set, like deposits (see [Attestation and quorum](steembridge.md#attestation-and-quorum)).

### Precompile

The steembridge precompile at `0x0000000000000000000000000000000000000900` exposes `confirmName`, `resolveName`,
`namesOf` and `awaitingRegistrationIds` for names. See the
[steembridge precompile](/develop/smart-contracts/precompiles/steembridge).

## End Block

`ExpireNameRegistrations` expires registrations whose current phase is older than `name_pending_timeout_blocks`:
`PENDING` registrations are measured from `created_at`, `AWAITING_CONFIRMATION` ones from `awaiting_since`. Expiry
removes the `(txid, op_index)` index entry and every recorded attestation, so the same Steem transfer can be attested
again; the record itself is kept, marked `EXPIRED`. An expired `AWAITING_CONFIRMATION` registration keeps the STEEM
that was credited to its destination.

It runs in the same EndBlocker as the bridge's sweeps, after `ExpireDeposits` (see
[End Block](steembridge.md#end-block)), and looks at no more than 1,000 open records per block across both phases.

## Events

| Type | Attributes | When |
| --- | --- | --- |
| `name_registration_created` | `registration_id`, `steem_account`, `txid`, `op_index` | First attestation |
| `name_registration_confirmed` | `registration_id`, `validator`, `confirmed_ratio` | A validator's attestation was recorded |
| `name_registration_mismatch` | `registration_id`, `stored_…` and `submitted_…` block, timestamp, account, gateway, amount and memo | An attestation's facts differ from the record's current facts |
| `name_registration_awaiting` | `registration_id`, `steem_account`, `destination`, `destination_type`, `amount` | Registration reached the threshold; amount credited |
| `name_registration_unclaimable` | `registration_id`, `steem_account` | Threshold reached but no valid destination in the memo |
| `name_registration_expired` | `registration_id`, `steem_account`, `txid`, `op_index` | Registration expired |
| `name_superseded` | `steem_account`, `old_registration_id`, `old_address`, `registration_id` | An existing link was replaced |
| `name_linked` | `registration_id`, `steem_account`, `address` | Link activated |

## Parameters

These parameters live in the `steembridge` module's parameter set and are changed only by governance
(`/steemvm.steembridge.v1.MsgUpdateParams`, see [steembridge parameters](steembridge.md#parameters)).

| Key | Type | Default | Mainnet | Description |
| --- | --- | --- | --- | --- |
| `name_service_enabled` | bool | `false` | `true` | Accept name registrations and confirmations; also turns the validator identity gate on |
| `name_registration_min_millisteem` | uint64 | `1` | `1` | Minimum registration transfer (0.001 STEEM); must be at least 1 |
| `name_pending_timeout_blocks` | uint64 | `50400` | `50400` | Blocks per registration phase before it expires; must be positive while the name service is on |
| `bridge_confirmation_threshold` | sdk.Dec | `0.666666666666666667` | `0.666666666666666667` | Share of bonded tokens needed to resolve an event (shared with the bridge) |

Live values: `steemvmd q steembridge params` or
[`https://api.steemvmscan.com/steemvm/steembridge/v1/params`](https://api.steemvmscan.com/steemvm/steembridge/v1/params).

## Errors

These are codes of the `steembridge` module (codespace `steembridge`). The full list is in
[steembridge errors](steembridge.md#errors).

| Code | Error | Notes |
| --- | --- | --- |
| 1111 | name service is disabled | |
| 1112 | name registration already resolved | Ante check only; a no-op in the message server |
| 1113 | registration submission does not match pending registration | Registered, never returned (mismatches are tallied per fact set) |
| 1114 | name registration not found | `MsgConfirmName` |
| 1115 | name registration is not awaiting confirmation | `MsgConfirmName` |
| 1116 | signer is not the registration's derived destination | `MsgConfirmName` |
| 1117 | registration amount below the name registration minimum | |
| 1118 | too many free name confirmations from this address this block | Registered, never returned: over the cap, the fee is charged instead |

## Client

### CLI

| Command | Description |
| --- | --- |
| `steemvmd tx steembridge confirm-name [registration-id]` | Confirm a name registration, signed by its destination |
| `steemvmd tx steembridge submit-name-registration [txid] [op-index] [steem-block] [steem-timestamp] [steem-account] [gateway-account] [amount-millisteem] [memo]` | Validator attestation (normally sent by the oracle client) |
| `steemvmd q steembridge resolve-name [steem-account]` | Address linked to a Steem username |
| `steemvmd q steembridge names-by-address [address]` | Names linked to an address |
| `steemvmd q steembridge name-registration [id]` | A registration |
| `steemvmd q steembridge name-registration-by-txid [txid] [op-index]` | A registration by its Steem transaction |
| `steemvmd q steembridge name-registrations-by-account [steem-account]` | Every registration of a name, expired and superseded ones included |
| `steemvmd q steembridge pending-name-registrations` | Registrations still collecting attestations |
| `steemvmd q steembridge awaiting-name-registrations` | Registrations waiting for confirmation |
| `steemvmd q steembridge awaiting-name-registrations-by-destination [address]` | Registrations an address can confirm |
| `steemvmd q steembridge validator-identity [validator-address]` | Steem identity of a validator (accepts `steemvaloper1…`, `steem1…` or `0x…`) |

Find and confirm a registration for your address:

```bash
steemvmd q steembridge awaiting-name-registrations-by-destination steem1... \
  --node https://rpc.steemvmscan.com:443
steemvmd tx steembridge confirm-name 12 --from mykey --chain-id SteemVM-Manaslu-81630 \
  --gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem
```

### gRPC and REST

The `steemvm.steembridge.v1.Query` service is served under `/steemvm/steembridge/v1/`:

| Query | REST endpoint |
| --- | --- |
| `ResolveName` | `/steemvm/steembridge/v1/name/{steem_account}` |
| `NamesByAddress` | `/steemvm/steembridge/v1/names_by_address/{address}` |
| `NameRegistration` / `NameRegistrationByTxid` | `…/name_registration/{id}` / `…/name_registration_by_txid/{txid}/{op_index}` |
| `NameRegistrationsByAccount` | `/steemvm/steembridge/v1/name_registrations_by_account/{steem_account}` |
| `PendingNameRegistrations` / `AwaitingNameRegistrations` | `…/pending_name_registrations` / `…/awaiting_name_registrations` |
| `AwaitingNameRegistrationsByDestination` | `…/awaiting_name_registrations_by_destination/{address}` |
| `ValidatorIdentity` | `/steemvm/steembridge/v1/validator_identity/{validator_address}` |

For example,
[`https://api.steemvmscan.com/steemvm/steembridge/v1/name/blaze.apps`](https://api.steemvmscan.com/steemvm/steembridge/v1/name/blaze.apps).
