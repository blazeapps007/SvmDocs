---
sidebar_position: 8
---

# Migrations and State Export

SteemVM changes its software with **in-place upgrades**: a governance proposal schedules an upgrade at a block height,
every node stops at that height, cosmovisor switches to the new binary, and the new binary migrates the existing state
before producing the next block. There is no new genesis, no chain ID change and no resync.
This page explains how those state migrations work, and how to export the state to JSON when you need to analyse it.

For the operator's side of an upgrade (staging the binary with `update.sh`, cosmovisor), see
[Upgrades](/validate/upgrades). The history of SteemVM's upgrade handlers, and what v0.0.9 does, is on the
[Upgrades](../modules/upgrade.md) module page.

## Store migrations in upgrade handlers

Each release that changes state registers an **upgrade handler** under a name that must match three things exactly:
the Makefile's `VERSION`, the binary's `steemvmd version`, and the `name` of the governance upgrade plan.
SteemVM's handlers live in
[`app/upgrades.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/upgrades.go).

At the upgrade height, x/upgrade calls the handler. Every handler starts with:

```go
vm, err := app.ModuleManager.RunMigrations(ctx, app.Configurator(), fromVM)
```

`RunMigrations` compares each module's stored consensus version (`fromVM`) with the version in the new binary and runs
the module's registered migrations in order. A module whose version didn't change is skipped. After that, the
handler can run release-specific steps. For example, the `v0.0.9` handler:

1. runs the module migrations,
2. ends the temporary oracle slashing relief of governance proposal 1 (`RestoreSlashing`, which also clears the miss
   counters and emits an `oracle_slashing_restore` event), and
3. runs the controlled EVM transaction reversal test (see [Incident Response](../security/incident-response.md)).

The whole handler runs inside the upgrade block, and its result is part of consensus: validators holding more than
2/3 of the voting power must compute the same state for the chain to continue.

### Adding stores

A release that adds a new module also needs a **store upgrade**, so the new module's KV store exists before the
handler runs. In SteemVM this is done with `upgradetypes.UpgradeStoreLoader`, set only when the upgrade info written
at the halt height has the matching name. The `v0.0.3` handler, for example, added the `oracledata` and `oracle`
stores this way. Releases `v0.0.4` to `v0.0.9` add no stores.

### Handlers on mainnet

Mainnet was launched fresh from genesis on release v0.0.8, so the handlers `v0.0.3` to `v0.0.8` (written for an
earlier chain) never run on mainnet: genesis already contains their results. **v0.0.9** was mainnet's first
in-place upgrade (governance proposal #3); its handler ran at block 595,320.

## Export State

`steemvmd` can dump the entire application state to a JSON file. This is useful for analysing the state at a given
height, or for starting a local test chain from real state. Stop the node first: the export needs the database,
which a running node keeps locked.

```bash
steemvmd export --home ~/.steemvm --output-document state.json
```

You can also export the state at a particular height (at the end of processing that block),
if the node still has that height (not pruned):

```bash
steemvmd export --height [height] --output-document state.json
```

To start a new chain at height 0 from the exported state, use `--for-zero-height`:

```bash
steemvmd export --height [height] --for-zero-height --output-document new_genesis.json
```

With the Docker setup, stop the node and run a one-off container on the same node home:

```bash
docker compose stop steemvm
docker compose run --rm -T --no-deps --entrypoint /root/go/bin/steemvmd steemvm \
  export --home /root/.steemvm > state.json
docker compose start steemvm
```

:::warning
A chain started from exported state reports the same EVM chain ID (81630) as mainnet. Transactions signed on it
are valid on mainnet too. Use throwaway keys.
:::

## Genesis migrations

`steemvmd genesis migrate` is the Cosmos SDK's tool to convert a genesis file between SDK versions.
SteemVM has never needed it: the chain is upgraded in place, and its genesis
([`Instructions/genesis.json`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/genesis.json))
is the v0.0.8 genesis the chain was launched from.
