---
sidebar_position: 1
---
# Overview

:::tip v0.0.9 upgrade
Mainnet has run v0.0.9 since block 595,320 (20 December 2026). If your node stopped there, see
[If the node halted without v0.0.9](./upgrade-to-v0-0-9.md#if-the-node-halted-without-v009).
:::

## How validation works

SteemVM is a Cosmos SDK chain secured by [CometBFT](https://github.com/cometbft/cometbft) (formerly Tendermint)
consensus. A set of validators commits new blocks: they take part in consensus by broadcasting votes signed with
their consensus key, and a block is final once validators holding more than 2/3 of the bonded stake have signed it.

Besides signing blocks, every bonded validator runs an **oracle client** next to its node. The client has three
SteemVM-specific duties:

- **Bridge attestations.** The client watches the Steem blockchain and attests deposits to the `svm.bank` gateway,
  name registrations, and the gateway's payouts. The chain acts on an event once validators holding at least 2/3 of
  bonded voting power have attested the same facts.
- **Price feed.** The client takes part in the commit-reveal price feed (`x/oracle/data`) for STEEM/USD, SBD/USD,
  STEEM/SBD and Steem's own feed price, once per vote period of 600 blocks (about an hour).
- **svm.bank multisig signer.** The client co-signs the `@svm.bank` multisig on Steem: it pays bridge-outs and keeps
  `svm.bank`'s signer weights equal to each validator's share of bonded stake.

See [Run the oracle client](./oracle.mdx) and [The svm.bank multisig](./svm-bank-multisig.md) for the details.

Validator candidates bond their own STEEM and can have STEEM delegated to them by other holders. Up to 100
validators (`max_validators`) can be in the active set, chosen by total stake. In December 2026 the active set has 13
validators.

There is no inflation on SteemVM: every STEEM on the chain was bridged in from Steem. Validators and their delegators
earn from fees instead:

- **Transaction fees.** Ordinary transaction fees are split 50% to stakers, 25% to the community pool and 25%
  burned.
- **Bridge fees.** The 0.25% bridge fee charged on deposits and bridge-outs goes 100% to stakers.

Validators set a commission on the rewards their delegators receive.

## Validator identity

SteemVM has no anonymous validators. To create a validator you must prove you own a Steem account:

- your validator's **moniker must be your Steem username**,
- that username must have an **ACTIVE** link in SteemVM's name service pointing at your validator's own address.

Until the v0.0.9 upgrade, the validator's `details` field must also carry the account's `owner`, `active` and
`posting` **public** keys. From v0.0.9, `details` is free text and the keys are no longer required.

The rule is enforced by a wrapper around the staking module (`app/stakinggate`), so it holds on every route a
validator can be created or edited by: a direct transaction, authz, interchain accounts, governance, and the EVM
staking precompile. The [mainnet guide](./mainnet.mdx) shows how to set up the link.

## Slashing

Validators can be slashed and jailed in two ways:

- **Consensus faults (x/slashing).** Signing fewer than 50 of the last 100 blocks jails the validator for 10 minutes
  and slashes 1% of its stake. Double-signing slashes 5% and tombstones the validator permanently.
- **Oracle duty (x/oracle).** Price votes and bridge attestations are scored together once per oracle slash window.
  A validator whose combined score falls below 50%, or that misses every bridge event or every price period in a
  window, is slashed and jailed. From v0.0.9 the window is 14,400 blocks (about 1 day) and the slash is 1%.

Slashing applies to the whole stake, including STEEM delegated by others. See
[Slashing and Jailing](./slashing-and-jailing.md) for the exact rules and how to unjail.

## Hardware

Mainnet validators run on ordinary cloud servers (for example a DigitalOcean Droplet). The validator guide asks for
at least:

* 2 vCPU
* 4 GB of RAM
* 80 GB of SSD storage

4 vCPU and 8 GB of RAM are recommended. `install.sh` warns if the server has less than about 3.5 GB of RAM or less
than 40 GB of free disk; it doesn't check the CPU. The chain grows over time, so plan to add disk as it does.

### Supported OS

The supported way to run a validator is Docker Compose on Linux. The one-command installer (`install.sh`) supports
Ubuntu and Debian; the DigitalOcean walkthrough uses Ubuntu 24.04 LTS. You can also build `steemvmd` from source on
Linux. It needs Go and a C compiler, because the binary is built with CGO.

### Network

The only port a validator must open to the internet is the CometBFT p2p port `26656`. The node's RPC, REST, gRPC and
EVM JSON-RPC ports are published on `127.0.0.1` only.

## What you need to start

* A Steem account whose username becomes your validator's name, and its **active** private key. The active key pays
  the 0.001 STEEM name registration and runs your oracle's `svm.bank` signer. You never need the owner key, the
  posting key or the master password.
* About 415 STEEM on that Steem account. The default setup bridges in 414 STEEM, stakes 400 STEEM and leaves the rest
  liquid for fees.
* A server that meets the hardware above.

## Before you start

:::tip
Seek legal advice before running a validator.
:::

Your Steem account is your public identity as a validator and delegators will look it up, so keep its profile up to
date and announce your validator on Steem.

## This Section

| Page | What it covers |
|---|---|
| [Join Mainnet](./mainnet.mdx) | One-command install, `new-validator.sh`, the manual Docker Compose path, running from source |
| [Upgrade to v0.0.9](./upgrade-to-v0-0-9.md) | Staging, voting on proposals #2 and #3, what happens at the height |
| [Run the Oracle Client](./oracle.mdx) | The three oracle duties, `oracle/.env`, the Go, Python and JS clients |
| [The svm.bank Multisig](./svm-bank-multisig.md) | How validators co-sign the Steem gateway account |
| [Slashing and Jailing](./slashing-and-jailing.md) | x/slashing and x/oracle rules, parameters, unjailing |
| [Setup & Configuration](./setup-and-configuration/run-a-validator.md) | Validator operations, config files, state sync, mempool, FAQ |
| [Operations](./operations/operator-scripts.md) | Operator scripts, monitoring, troubleshooting, backups, public RPC nodes |
| [Security](./security/index.md) | Keys, KMS, sentry nodes, checklist |
| [Upgrades](./upgrades/index.md) | cosmovisor, `update.sh`, the list of upgrades, rollback |

The validator guide in the repository is the reference for every step:
[`Instructions/README.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/README.md).
To report a security issue, follow the
[security policy](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/SECURITY.md): don't open
a public issue.
