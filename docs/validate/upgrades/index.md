---
sidebar_position: 1
---

# Overview

Learn how to manage chain upgrades for SteemVM full and validator nodes. There are different categories of upgrades:

- **Planned or Unplanned**: Chain upgrades can be scheduled at a given height through a governance software upgrade
  proposal, or coordinated off-chain in an emergency.
- **Breaking or Non-breaking**: Upgrades can be state-machine breaking, which means every validator must switch to
  the new binary at the same height.
- **Data Reset Upgrades**: Some upgrades move the network to a new chain and need a data reset. SteemVM mainnet
  (`SteemVM-Manaslu-81630`) itself was launched fresh from genesis on v0.0.8.

Validators can also choose how to manage an upgrade:

- **Automatic or Manual Upgrades**: SteemVM nodes run under `cosmovisor`, which switches binaries by itself at the
  upgrade height. Running without cosmovisor is possible but needs a manual binary swap at the exact height.

:::tip
**Using the Docker Compose setup?** Usually one command per upgrade is enough, from the repository root:

```bash
./update.sh
```

It stages the scheduled version for cosmovisor, moves your oracle client to the new release, and never resets or
re-syncs your node. Coming from v0.0.8, switch branches with git first; see
[Upgrade to v0.0.9](../upgrade-to-v0-0-9.md).
:::

## Planned Upgrades

Planned upgrades are coordinated, scheduled upgrades that use the
[upgrade module](https://docs.cosmos.network/sdk/v0.53/build/modules/upgrade). They upgrade SteemVM to a new (breaking)
software version at a given height, and the new binary's upgrade handler migrates the state.

### Governance Proposal

A governance proposal with a `MsgSoftwareUpgrade` schedules a `Plan` with a **name** and a **height**. The name is the
release version (for example `v0.0.9`) and must match three things exactly:

- the upgrade handler registered in the new binary (`app/upgrades.go`);
- the version the binary reports, fixed by the Makefile's `VERSION` (`steemvmd version` prints `0.0.9` for the plan
  `v0.0.9`);
- the cosmovisor slot the binary is staged in (`cosmovisor/upgrades/<name>/bin`).

:::tip
All governance proposals, including software upgrades, need to wait for the voting period to conclude before the
upgrade can be executed. Mainnet's genesis set a voting period of 2 days (1 day for an expedited proposal).
Governance proposal #2, whose vote ends on 8 December 2026 at 23:49 UTC, raises the regular voting period to 7 days and
changes nothing else. The minimum deposit is 10 STEEM (50 STEEM expedited), and the deposit period is 2 days. Check the
current values with `steemvmd query gov params`.
:::

If the proposal passes, the upgrade `Plan` is persisted to the chain state and scheduled at the given height. At that
height every node running the old binary halts, and cosmovisor restarts it with the staged binary. The upgrade can be
delayed or cancelled by a new proposal before the height.

Check whether an upgrade is scheduled:

```bash
curl -s https://api.steemvmscan.com/cosmos/upgrade/v1beta1/current_plan
```

### Hard Forks

SteemVM has no hard-fork upgrade mechanism (an upgrade scheduled in code rather than by governance). Every upgrade
goes through governance. See [Hard Fork Upgrades](./hard-fork-upgrades.md) for the faster options.

## Unplanned Upgrades

Unplanned upgrades are upgrades where all the validators need to gracefully halt and shut down their nodes at
exactly the same point. This can be done by setting `halt-height` in `app.toml` (or the `--halt-height` flag). Such an
upgrade has to be coordinated among the validators off-chain.

:::tip
If an unplanned upgrade also changes the state in a way that requires a new genesis, the network moves to a new chain:
the genesis state is exported, the chain data is reset, and every node starts from the new genesis. Explorers and other
infrastructure then need archive nodes of the old chain to serve its history.
:::

## Breaking and Non-Breaking Upgrades

SteemVM releases are numbered `vX.Y.Z` and live on `release/vX.Y.Z` branches of the
[repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM). Each release's upgrade is state-machine
breaking and runs through a governance proposal at a fixed height.

- **Breaking releases** must be switched to at the upgrade height by every validator. A node that runs a newer binary
  **before** the height halts with `BINARY UPDATED BEFORE TRIGGER`, and a node that stays on the old binary after the
  height can't follow the chain.
- **Non-breaking rebuilds** of the version a node already runs (for example a rebuilt image with patched OS packages)
  can be applied at any time. `update.sh` refreshes the node image only in this case.

## Data Reset Upgrades

Data reset upgrades require node operators to reset the blockchain state and restart their nodes from a clean
state, but using the same validator keys. SteemVM did this once, when mainnet was launched fresh on v0.0.8. If a
future release moves the network to a new chain, `update.sh` hands over to `./reset.sh`, which installs the new
genesis, keeps your keys, address and `oracle/.env`, and rejoins you as a validator.

## Automatic or Manual Upgrades

With every new software release, we strongly recommend full nodes and validator operators to upgrade.

You can upgrade your node by either:

- letting cosmovisor switch to a staged binary at the upgrade height (`./update.sh` stages it for you). See
  [Automated Upgrades](./automated-upgrades.md); or
- swapping the binary yourself when the node halts. See [Manual Upgrades](./manual-upgrades.md).

The upgrades so far are listed in [List of Upgrades](./list-of-upgrades.md).
