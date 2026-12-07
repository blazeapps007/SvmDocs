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

The check applies on every route: direct transactions, `authz`, ICA, governance and the EVM staking precompile. It
is skipped when `name_service_enabled` is off. Genesis validators skip it, because the module's parameters aren't
set yet when genesis transactions are delivered. The `ValidatorIdentity` query returns the parsed username and keys
of any validator.

### Fee exemption

Name messages follow the same fee rule as the bridge's validator duties (see
[Fee exemption](steembridge.md#fee-exemption)). The Cosmos ante handler skips the fee for:

- `MsgSubmitNameRegistration` from a bonded validator, if the message would be accepted;
- `MsgConfirmName` from the registration's destination address, up to 10 per address per block.

A transaction that doesn't qualify pays the normal fee.

### Registration amount

Registrations pay no bridge fee and create no `Deposit` record. The registration transfer is real STEEM held in
`@svm.bank`, so the amount credited to the destination goes through the bridge's shared mint path and is backed 1:1,
like a deposit. Only deposits and withdrawal payouts are bridge-duty events for
[oracle slashing](oracle.md); name attestations are not.

## State

State is stored with `cosmossdk.io/collections` under the `steembridge` store key.

| Object | Description |
| --- | --- |
| `NameRegistration` (by id) | One record per registration transfer, with its confirmations and status |
| Name indexes | By `(txid, op_index)`, by status, by Steem account, awaiting by destination |
| `NameRecord` | Active links, by Steem account and by address |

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

## Messages

| Message | Signer | Description |
| --- | --- | --- |
| `MsgSubmitNameRegistration` | bonded validator | Attest a name registration transfer: `txid`, `op_index`, `steem_block`, `steem_timestamp`, `steem_account`, `gateway_account`, `amount_millisteem`, `memo` |
| `MsgConfirmName` | the registration's destination (`confirmer`) | Accept `registration_id` and activate the link |

`gateway_account` in attestations must be `svm.bank`.

### Precompile

The steembridge precompile at `0x0000000000000000000000000000000000000900` exposes `confirmName`, `resolveName`,
`namesOf` and `awaitingRegistrationIds` for names. See the
[steembridge precompile](/develop/smart-contracts/precompiles/steembridge).

## End Block

`ExpireNameRegistrations` expires registrations whose current phase is older than `name_pending_timeout_blocks`. It
runs in the same EndBlocker as the bridge's sweeps, after `ExpireDeposits` (see [End Block](steembridge.md#end-block)),
and looks at no more than 1,000 of the oldest open records per block.

## Events

| Type | When |
| --- | --- |
| `name_registration_created`, `name_registration_confirmed`, `name_registration_mismatch` | Name attestations |
| `name_registration_awaiting` | Registration reached the threshold |
| `name_registration_unclaimable`, `name_registration_expired` | Registration failed or expired |
| `name_linked`, `name_superseded` | Link activated, old link replaced |

## Parameters

These parameters live in the `steembridge` module's parameter set.

| Key | Type | Mainnet value | Description |
| --- | --- | --- | --- |
| `name_service_enabled` | bool | `true` | Accept name registrations; also turns the validator identity gate on |
| `name_registration_min_millisteem` | uint64 | `1` | Minimum registration transfer (0.001 STEEM) |
| `name_pending_timeout_blocks` | uint64 | `50400` | Blocks per registration phase before it expires |
| `bridge_confirmation_threshold` | sdk.Dec | `0.666666666666666667` | Share of bonded tokens needed to resolve an event (shared with the bridge) |

Live values: `steemvmd q steembridge params` or
[`https://api.steemvmscan.com/steemvm/steembridge/v1/params`](https://api.steemvmscan.com/steemvm/steembridge/v1/params).

## Errors

Name service errors are codes 1111 to 1118 of the `steembridge` module: disabled, already resolved, mismatch, not
found, not awaiting confirmation, signer is not the destination, below the minimum, too many free confirmations. The
full list is in [steembridge errors](steembridge.md#errors).

## Client

### CLI

| Command | Description |
| --- | --- |
| `steemvmd tx steembridge confirm-name [registration-id]` | Confirm a name registration |
| `steemvmd tx steembridge submit-name-registration …` | Validator attestation (normally sent by the oracle client) |
| `steemvmd q steembridge resolve-name [steem-account]` | Address linked to a Steem username |
| `steemvmd q steembridge names-by-address [address]` | Names linked to an address |
| `steemvmd q steembridge awaiting-name-registrations-by-destination [address]` | Registrations an address can confirm |
| `steemvmd q steembridge validator-identity [validator-address]` | Steem identity of a validator |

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
