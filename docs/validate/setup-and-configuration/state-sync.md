---
sidebar_position: 4
---
# State Sync

Learn about CometBFT state sync, how SteemVM nodes serve snapshots, and how to sync a node with it.

:::tip
**Note**: Only curious about how to sync a node with the network? Skip to [this section](#state-syncing-a-node).
:::

## CometBFT State Sync

State sync allows a new node to join a network by fetching a snapshot of the network state at a recent height,
instead of fetching and replaying all historical blocks. Since application state is smaller than the combination of
all blocks, and restoring state is faster than replaying blocks, this reduces the time to sync with the network from
hours or days to minutes.

When CometBFT starts with an empty state (`LastBlockHeight == 0`) and state sync enabled, it discovers snapshots
offered by its peers over p2p, offers them to the application, fetches the chunks of an accepted snapshot from the
peers that have it, and applies them. CometBFT then uses **light client verification** against a trusted height and
hash to check that the restored application's app hash matches the chain. After that it switches to block sync for
the remaining blocks and joins consensus.

The trusted hash must be obtained from a trusted source, but the RPC servers used for light client verification do
not need to be trusted: the app hash and height anchored by your trusted hash are the only pieces of information
that are trusted when restoring snapshots.

Note that state synced nodes have a truncated block history starting at the height of the restored snapshot. Networks
need a few nodes that keep the complete block history, for auditability and backup.

For more details, see the [CometBFT documentation](https://docs.cometbft.com/) on state sync.

## Cosmos SDK Snapshots

The Cosmos SDK implements the application side of state sync: at a configurable interval it exports the
application's state stores at that height, compresses them and saves them as a snapshot in the node's
`data/snapshots` directory. Peers fetch these snapshots over p2p when they state-sync.

SteemVM's shipped `app.toml` makes every node take a snapshot every 1000 blocks and keep the last 2:

```toml
[state-sync]
  # Serve state-sync snapshots so new validators can fast-bootstrap instead of
  # replaying every block from genesis. A snapshot every 1000 blocks, keeping
  # the last 2. Set 0 to disable serving on this node.
  snapshot-interval = 1000
  snapshot-keep-recent = 2
```

When taking a snapshot, the node logs messages like:

```bash
Creating state snapshot    module=main height=3000
Completed state snapshot   module=main height=3000
```

State sync only works if some of your peers serve snapshots, so please keep this setting on. If your `app.toml`
predates it, add the two lines and restart the node. The first snapshot appears at the next height that is a multiple
of 1000.

## State Syncing a Node

There is no public snapshot download service for SteemVM. New nodes state-sync over p2p from the validators' own
snapshots, using <https://rpc.steemvmscan.com> (the public CometBFT RPC) as the source of the trust anchor.

:::tip
The scripts do all of this for you:

- `new-validator.sh` state-syncs a brand-new node once the chain is old enough;
- `./reset.sh` wipes an existing node's chain data, keeps every key, and state-syncs;
- `./update.sh --resync` does the same for a broken node (corrupt data, app hash mismatch, too far behind) on the
  binary the chain runs today.

Right after a chain upgrade, wait for the first snapshot taken after the upgrade height. The new binary refuses to run
from an older one (`BINARY UPDATED BEFORE TRIGGER`). For v0.0.9 that is block 596,000. `new-validator.sh` checks this
before it starts; `reset.sh` and `update.sh --resync` don't, so don't wipe a node before then.

Use the manual steps below only if you want to understand or control each step.
:::

You need:

- a trusted height, comfortably behind the chain tip so that a snapshot at or before it exists;
- the block hash at that height, from a trusted source;
- at least two RPC servers for light client verification.

### 1. Stop the node and wipe its chain data

This keeps your keys (`priv_validator_key.json`, `node_key.json`, the keyring) and config. Don't start the node yet.

```bash
docker compose stop steemvm
docker compose run --rm --no-deps --entrypoint /root/go/bin/steemvmd steemvm \
  comet unsafe-reset-all --home /root/.steemvm --keep-addr-book
```

:::danger
Never delete `~/.steemvm` wholesale: it holds your `priv_validator_key.json` and keyring.
:::

### 2. Fetch a trust anchor

The scripts use a height 1000 blocks behind the tip:

```bash
SEED_RPC=https://rpc.steemvmscan.com    # or http://<a-live-peer>:26657
LATEST=$(curl -fsS "$SEED_RPC/status" | jq -r '.result.sync_info.latest_block_height')
TRUST_HEIGHT=$((LATEST - 1000))
TRUST_HASH=$(curl -fsS "$SEED_RPC/commit?height=$TRUST_HEIGHT" | jq -r '.result.signed_header.commit.block_id.hash')
echo "trust_height=$TRUST_HEIGHT trust_hash=$TRUST_HASH"
```

Output example (numbers will be different):

```bash
trust_height=416041 trust_hash=F0C78FD4AE4DB5E76A298206AE3C602FF30668C521D753BB7C435771AEA47189
```

### 3. Configure `[statesync]`

Edit the node home's `~/.steemvm/config/config.toml` (and `Instructions/config.toml`, to keep the two in step):

```toml
[statesync]
enable = true
rpc_servers = "https://rpc.steemvmscan.com:443,http://<another-live-peer>:26657"
trust_height = <TRUST_HEIGHT from above>
trust_hash = "<TRUST_HASH from above>"
trust_period = "168h0m0s"
```

`rpc_servers` needs **2 or more** entries; the light client cross-checks them against each other. Two independent
peers are stronger than the same one twice (the shipped template lists `https://rpc.steemvmscan.com:443` twice as a
placeholder).

Make sure `persistent_peers` lists live peers, since snapshots are fetched over p2p from them.
`./update_peers.sh` rebuilds the list.

### 4. Start the node

```bash
docker compose up -d
docker compose logs -f steemvm
```

When the node starts, it looks for a state sync snapshot in the network and restores it:

```bash
Discovering snapshots for 15s
Discovered new snapshot        height=416000 hash=...
Offering snapshot to ABCI app  height=416000 hash=...
Snapshot accepted, restoring   height=416000 hash=...
Fetching snapshot chunk        height=416000 chunk=0 total=...
Applied snapshot chunk         height=416000 chunk=0 total=...
Verified ABCI app              height=416000 appHash=...
Snapshot restored              height=416000 hash=...
```

After the snapshot is restored the node falls through to normal block sync. Wait for
`"catching_up": false`:

```bash
curl -s http://localhost:26657/status | grep catching_up
```

### 5. Turn state sync off again

`enable` only affects the bootstrap of an empty node home, but turning it off avoids surprises on a later reset:

```bash
sed -i.bak -E '/^\[statesync\]/,/^\[/{s/^enable = true/enable = false/}' ~/.steemvm/config/config.toml
```

### When state sync can't work

If no reachable peer has a snapshot yet, the "discovering snapshots" phase finds nothing and keeps waiting. Check
that your `persistent_peers` are live and that the trust height isn't older than the oldest snapshot they keep. The
scripts don't attempt state sync on a chain younger than 1500 blocks; there, a plain replay from genesis is cheap.

Replaying from genesis (`./reset.sh --no-statesync`) needs the binary of every version the chain has run, switched at
each upgrade height. Mainnet has run two (v0.0.8 up to block 595,320, then v0.0.9), so use state sync.
