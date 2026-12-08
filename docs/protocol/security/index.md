---
sidebar_position: 1
---

# Security Overview

SteemVM's [security policy](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/SECURITY.md)
(`SECURITY.md` in the repository) describes what the chain enforces, what it trusts, what is known and not yet fixed,
and how the published Docker images are built. This page summarises it. Read the policy itself for the details.

## Reporting a vulnerability

All reports are public: open an issue on the
[SteemVM GitHub repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM/issues). There is no private
reporting channel.
See [Bugs](../bugs.md) for what to include and where non-security bugs go.

## What the chain enforces

* **Validator identity.** Every validator's moniker must be an active Steem name owned by its operator. (Until
  v0.0.9 its `details` also had to carry the Steem account's public keys; from v0.0.9 `details` is free text.)
  The rule is enforced in x/staking's message
  server, so it holds on every route: direct transactions, interchain accounts, governance and the staking
  precompile. Validator creation and edits cannot be granted or executed through authz at all.
* **Bridge attestations.** Deposits, name registrations and withdrawal payouts resolve only once validators holding
  at least 2/3 of the bonded voting power attest the **same** facts; attestations are tallied per distinct set of
  facts, so a minority cannot fix the facts by attesting first. Attestations for Steem blocks below the chain's
  genesis anchor (`relayer_start_block`) are rejected.
* **Payouts.** A bridge-out is paid as one Steem transaction from `svm.bank`: the transfer with the user's memo and a
  `custom_json` naming the withdrawal. The payout attestation carries the observed recipient, memo, amount and asset,
  and both the chain and the oracle clients compare them with the withdrawal. Unpaid withdrawals are refunded
  automatically after about 3.5 days.
* **No unbacked supply.** Bridge-outs are limited, per asset, to what was bridged in (including the genesis
  allocation, which was funded on Steem before launch). Bridge-outs to the gateway itself, and memos over 256 bytes or
  with control characters, are refused.
* **Module accounts.** Every module account is blocked in x/bank.
* **Gas floor.** The fee market's minimum gas price is 1 gwei, so EVM fees are never zero. Only validator bridge
  attestations and name confirmations are fee-exempt, within per-block caps.
* **svm.bank signer keys.** The oracle's multisig signer uses only the validator's Steem **active** key, and refuses to
  start with an owner key, posting key or master password, or with an active key that doesn't belong to the
  validator's verified Steem account.
* **Nodes hold no account keys.** From release v0.0.9 a running node uses an empty keyring, `allow-insecure-unlock`
  is off by default, and custom JavaScript tracers are off unless enabled.

## Trust assumptions and known risks

The policy lists these openly:

* **Validators holding 2/3 of the bonded power are trusted for the bridge.** Together they could attest deposits that
  never happened, mint against them and bridge out. The planned mitigation is client-side: signers checking every
  minted deposit against Steem before approving any `svm.bank` transaction.
* **Governance can lower `bridge_confirmation_threshold`.** Parameter validation only requires a value between 0 and 1.
  Validators should watch every parameter-change proposal and vote *NoWithVeto* on one like this. A chain-side
  minimum of 2/3 is planned.
* **Direct control of `svm.bank`** needs 75% of the signer weight, which follows stake.
* **A very late payout can race the automatic refund** and pay twice. Signers never propose a payout close to the
  refund deadline, and an attestation after a refund is a no-op that emits `withdrawal_payout_attested_after_refund`.
* **Public JSON-RPC exposes `debug_*`** for explorers. Operators of public endpoints should rate-limit or filter it.

## Dependencies and advisories

Release v0.0.9 builds on Go 1.26.11, Cosmos SDK v0.54.5, cosmos/evm v0.7.5, CometBFT v0.39.4 and ibc-go v11.2.0.
The move from cosmos/evm v0.7.3 to v0.7.5 brings in the fixes for 31 upstream security advisories
(see [Audits](./audits.md)). CI runs `govulncheck` on every change, and `SECURITY.md` lists the open findings
and their status.

## Incidents

SteemVM's answer to an exploit is a consensus-approved reversal of the affected EVM transactions, without halting the
chain. See [Incident Response](./incident-response.md).
