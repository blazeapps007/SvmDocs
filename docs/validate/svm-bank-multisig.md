---
sidebar_position: 5
---

# The svm.bank Multisig

## What is svm.bank?

`@svm.bank` is the SteemVM gateway account on the Steem blockchain. Users bridge STEEM and SBD in by sending them to
`svm.bank`, and bridge-outs are paid from it. The account name is a hardcoded constant in the chain
(`x/oracle/bridge/types.GatewayAccount`); governance can't change it.

`svm.bank` has no keys of its own. Its owner, active and posting authorities each contain only **account
authorities**: the Steem accounts of SteemVM's validators, each with a weight, and a threshold. A transaction from
`svm.bank` is valid only when it carries signatures from validators whose weights add up to the threshold. The
validators together are the bank; no single party, including the SteemVM team, can move its funds.

Co-signing `svm.bank` is a validator duty. It is performed by the **`svm.bank` signer** built into every oracle client
(Go, Python and JS), turned on with `ORACLE_MULTISIG_ENABLED=true`. `new-validator.sh` and `reset.sh` turn it on for
you.

## Weights Follow Stake

The signer keeps `svm.bank`'s authorities equal to each validator's exact share of bonded stake on SteemVM:

1. Take the validators that are bonded, not jailed, and whose moniker is an ACTIVE name link owned by the operator.
   Keep the top 40 by stake (Steem allows at most 40 accounts in one authority).
2. Give each validator `floor(10000 × stake / total)` weight points, then hand the leftover points to the largest
   remainders (largest-remainder apportionment). Every validator gets at least 1 point.
3. The weights always sum to exactly **10,000**, and the threshold is **7,500** (75%).
4. Owner, active and posting authorities are identical; the memo key is unchanged.

Because the threshold is 75% and weights follow stake, moving funds from `svm.bank` takes approvals from validators
holding 75% of SteemVM's bonded stake. Always read the live authority from Steem; never hard-code it.

### Re-weighting

When stake moves, the signers propose a new authority. To make every signer compute the same thing, a proposal uses a
**snapshot height** `S`: the latest multiple of 1,000 at least 10 blocks behind the SteemVM tip. The proposal is titled
`Validator set @svm:<S>`. A reviewing signer recomputes the authority at height `S` from historical queries and
approves only if:

- `S` is a multiple of 1,000 and at most 3,000 blocks old;
- owner, active and posting each equal the recomputed authority byte for byte, and the memo key is unchanged;
- membership changed, or a weight moved by more than `ORACLE_MULTISIG_REWEIGHT_TOLERANCE` points (default 50).

Steem allows one owner change per hour, so the signers also wait 60 minutes after the last one.

## How a Bridge-Out Is Paid

1. A user bridges out with `MsgBridgeOut` (or the `bridgeOut` precompile function). The chain burns the coins and
   records a `REQUESTED` withdrawal. The 0.25% bridge fee goes to stakers.
2. A designated signer proposes the payout: **one Steem transaction with exactly two operations**:

    ```json
    ["transfer", { "from": "svm.bank", "to": "<destination>", "amount": "12.345 STEEM", "memo": "<the user's memo>" }]
    ["custom_json", { "required_auths": ["svm.bank"], "required_posting_auths": [], "id": "svm-withdrawal", "json": "{\"withdrawal_id\":\"7\"}" }]
    ```

    The transfer carries the user's memo unchanged, so an exchange deposit tag arrives intact. The `custom_json` links
    the payout to the withdrawal; only `svm.bank`'s active authority can sign it, so it can't be forged.
3. The other signers check it against the chain and approve it with their own active keys. Once approvals reach
   7,500, any signer broadcasts it with the minimal set of signatures.
4. The validators' oracle clients see the payout on Steem and attest it with `MsgAttestWithdrawalPayout`. At 2/3 of
   bonded voting power the withdrawal becomes `PROCESSED`.

A signer approves a payout only if all of these hold:

- the withdrawal is `REQUESTED` on SteemVM;
- the recipient, amount (the **net** amount, 3 decimals, STEEM or SBD per its asset) and memo match the withdrawal
  exactly;
- the withdrawal is not about to be refunded: at least `ORACLE_MULTISIG_PAYOUT_MARGIN_BLOCKS` (default 14,400)
  blocks remain before its `withdrawal_timeout_blocks` refund;
- `svm.bank`'s history has no payout for that withdrawal yet;
- it is the earliest correct live proposal for that withdrawal, and the signer hasn't approved another unexpired
  proposal for it.

The signer records every approval in a write-ahead journal before publishing it, so it can never approve two payouts
for one withdrawal. Anything that might become correct later is an abstain, re-reviewed on every pass. Treasury and
recovery operations always abstain, so a person decides.

If no payout is attested within `withdrawal_timeout_blocks` (50,400 blocks, about 3.5 days), the chain refunds the
net amount to the sender automatically.

## The Proposal Protocol

Proposals and votes live on Steem itself, in each validator's own account metadata, so no server is needed:

- each validator keeps an `svm_ms` key in its account's `posting_json_metadata`, holding the proposals it created
  (`props`) and its votes on any proposal (`votes`);
- a proposal's ID is the Steem transaction ID of its unsigned transaction, and every reader recomputes it;
- an approval is the validator's signature over the transaction, made with its **active** key; a denial is a vote
  with no signature;
- proposals expire after 58 minutes (Steem rejects transactions more than an hour ahead);
- anyone may execute a proposal whose approvals reach the threshold; execution needs no key.

The designated proposer for a payout is the member at index `withdrawal id mod N` (members in name order); others
step in after a delay if it doesn't. Duplicates are harmless because each signer approves at most one proposal per
withdrawal.

The details are in [`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md)
§11 (the exact rules all three clients implement) and
[`oracle/multisigguide.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/multisigguide.md)
(how the multisig works, byte-level transaction formats, test vectors).

## Only the Active Key

`svm.bank`'s authorities name validator **accounts**, and Steem resolves each account authority through that
account's **active** authority. So a validator approves every `svm.bank` transaction, including owner-authority
changes, with its own active key. The signer needs nothing else:

- set `ORACLE_STEEM_ACTIVE_WIF` to your Steem active private key;
- never configure an owner key, posting key or master password. The client refuses to start if
  `ORACLE_STEEM_OWNER_WIF`, `ORACLE_STEEM_OWNER`, `ORACLE_STEEM_POSTING_WIF`, `ORACLE_STEEM_MASTER_PASSWORD`,
  `ORACLE_STEEM_PASSWORD`, `OWNER`, `POSTING` or `MASTER_PASSWORD` is set;
- it also refuses to start unless its Steem account is your validator's moniker (an ACTIVE name link owned by you),
  the key meets the account's active threshold, and the key is **not** one of the account's owner keys.

Because `svm.bank` refers to validators by account name, you can rotate your own Steem keys at any time without any
change on `svm.bank`. Update `ORACLE_STEEM_ACTIVE_WIF` and restart the oracle.

## Running the Signer

```bash
# oracle/.env
ORACLE_MULTISIG_ENABLED=true
ORACLE_STEEM_ACTIVE_WIF=<your Steem active key>
# ORACLE_MULTISIG_DRY_RUN=true   # log every decision, publish nothing
```

```bash
docker compose --profile go up -d      # or --profile python / --profile js: exactly one
docker compose logs -f oracle-go       # every decision is logged with the proposal ID and reason
```

There are no separate commands: each pass (every 10 seconds by default) votes, proposes and executes on its own.

Operating notes:

- **One signer per validator.** Two writers on the same Steem account would overwrite each other's votes. The signer
  holds an exclusive lock on its state volume.
- **Keep the state volume.** `oracle-data` holds the approval journal that prevents double approvals. Don't delete it
  while the signer runs.
- **Keep Resource Credits.** Each vote is an `account_update2` on your Steem account and costs RC. A signer without RC
  can't vote.
- **Keep shared rules identical.** `ORACLE_MULTISIG_THRESHOLD_PERCENT` (75), `ORACLE_MULTISIG_REWEIGHT_TOLERANCE`
  (50) and `ORACLE_MULTISIG_PAYOUT_MARGIN_BLOCKS` (14,400) are rules every signer must agree on. Leave the defaults.
- **Optional caps.** `ORACLE_MULTISIG_MAX_PER_TX_STEEM` / `_SBD` make your signer abstain on payouts above a limit.
- **Start with a dry run** if you want to watch the signer's decisions before it publishes anything.
- **Vote only.** `ORACLE_MULTISIG_PROPOSE=false` stops your signer from proposing, and `ORACLE_MULTISIG_EXECUTE=false`
  from broadcasting ready proposals. Both default to `true`; `ORACLE_MULTISIG_INTERVAL` (default `10s`) sets the pass
  interval.
- **Moving the signer.** If you move the oracle to another server without its `oracle-data` volume, wait until the old
  signer has been stopped for over an hour before starting the new one. See
  [Backup and Migration](./operations/backup-and-migration.md).

| Signer log line | Meaning |
|---|---|
| `svm.bank signer ready` | Started: the key, account and vectors checked out |
| `svm.bank signer: init failed, retrying` | A start-up check failed (key, account, Steem RPC); it retries every 30 seconds |
| `svm.bank: propose`, `svm.bank: published` | It proposed, or published its votes in `posting_json_metadata` |
| `svm.bank: executed` | It broadcast a proposal that reached the threshold |
| `svm.bank signer: no Steem node serves svm.bank's account history; rebuilding it from blocks` | Slower, but works. Add nodes that serve account history to `ORACLE_STEEM_RPCS` |

## Trust Model

The bridge trusts the validator set:

- validators holding 2/3 of bonded voting power decide what happened on Steem (deposits, registrations, payouts);
- validators holding 75% of `svm.bank`'s weight, which follows stake, can move `svm.bank`'s funds.

The chain limits the damage of a bad payout: per asset, burned + net can never exceed what was bridged in, and an
unpaid withdrawal is refunded automatically. The remaining risks are listed in
[`SECURITY.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/SECURITY.md). The
project app at <https://svmapp.com> shows `svm.bank`'s reserves next to the chain's supply.
