---
sidebar_position: 3
---
# Disk Usage Optimization

Customize the configuration settings to lower the disk requirements for your validator node.

The blockchain database grows over time, depending on block speed and transaction volume. SteemVM's validators run on
80 GB SSDs today; plan to add disk as the chain grows.

There are a few configurations that reduce the required disk usage. Some of these changes take full effect only when
you apply them and then sync from scratch (for example with [state sync](./state-sync)). Edit the files in
`~/.steemvm/config/` and restart the node afterwards.

:::warning
Some of these settings make your node unsuitable for serving others: a node that indexes nothing can't answer
transaction queries, and a node that serves no snapshots can't help new validators state-sync. If you run public
endpoints, do it on a separate full node with the defaults.
:::

## Indexing

If you do not need to query transactions from the specific node, you can disable CometBFT's transaction indexing. In
`config.toml` set:

```toml
[tx_index]
indexer = "null"
```

If you do this on an already synced node, the collected index is not purged automatically; you need to delete it
manually. The index is located under the database directory with the name `data/tx_index.db/`.

The EVM JSON-RPC server keeps its own indexer. The Docker image starts the node with `--json-rpc.enable-indexer`,
which EVM queries against this node (transaction receipts, logs and so on) rely on. Leave it on unless nothing queries
this node's EVM JSON-RPC.

## State-sync snapshots

The shipped `app.toml` makes every node take and serve a state-sync snapshot every 1000 blocks and keep the last 2:

```toml
[state-sync]
snapshot-interval = 1000
snapshot-keep-recent = 2
```

New validators state-sync from these snapshots, fetched over p2p from your peers, so please keep them on if you can.
To stop taking snapshots on this node, set:

```toml
snapshot-interval = 0
```

## Configure pruning

The shipped `app.toml` uses `pruning = "default"`, which keeps the recent application states the SDK keeps by default
and prunes older ones. To keep fewer states, use a custom strategy:

```toml
pruning = "custom"
pruning-keep-recent = "100"
pruning-interval = "10"
```

Configuring `pruning-keep-recent = "0"` might sound tempting, but this will risk database corruption if `steemvmd` is
killed for any reason. Thus, it is recommended to keep a few of the latest states.

:::warning
The `svm.bank` signer re-computes validator-set proposals from **historical queries** at a snapshot height up to 3,000
blocks old. If your node has pruned that height, your signer abstains instead of voting. Keep at least the last few
thousand states (`pruning-keep-recent` of 3000 or more) on a validator that runs the signer.
:::

`min-retain-blocks` (shipped `0`, keep all blocks) lets the node also prune old CometBFT blocks. Leave it at `0`
unless you understand the effect on evidence handling and state-sync serving.

## Logging

By default the logging level is set to `info`, and this produces a lot of logs. This log level might be good when
starting up to see that the node starts syncing properly. However, after you see the syncing is going smoothly, you
can lower the log level to `warn` (or `error`). In `config.toml` set:

```toml
log_level = "warn"
```

Docker keeps container logs on disk too. `docker-compose.yml` caps them at 20 MB per container (2 files of 10 MB, oldest
dropped first), so 40 MB for the node and its oracle. A container created before this setting existed gets it when it is
recreated. `./update.sh` recreates the oracle; for the node, run this from the repository root after `git pull`. It
restarts the node once, on the same node home:

```bash
export STEEMVM_HOME="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/root/.steemvm"}}{{.Source}}{{end}}{{end}}' steemvm-node)"
docker compose up -d --no-deps steemvm
```

Recreating a container deletes its old log.

## Check your disk usage

```bash
du -sh ~/.steemvm/data/*
df -h /
```

`application.db` (application state) and `blockstore.db` (blocks) are normally the largest directories.
