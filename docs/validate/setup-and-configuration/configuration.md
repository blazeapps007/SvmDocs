---
sidebar_position: 2
---

# Configuration

## Configuration Files

A SteemVM node reads three files in its home's `config/` directory (`~/.steemvm/config`):

| File | Holds |
|---|---|
| `config.toml` | CometBFT settings: p2p, peers, consensus timeouts, mempool type, state-sync |
| `app.toml` | Application settings: gas price floor, pruning, APIs, EVM JSON-RPC, EVM mempool, snapshots |
| `client.toml` | CLI defaults: chain ID, keyring backend, node address |

The repository ships the templates `Instructions/config.toml.example` and `Instructions/app.toml.example`. With Docker
Compose, the image's entrypoint copies them to `Instructions/config.toml` and `Instructions/app.toml` if those don't
exist yet, and, on an empty node home only, copies them (with `client.toml` and `genesis.json`) into
`~/.steemvm/config`. After that the node home keeps its own copies: edit `~/.steemvm/config/*.toml` and restart the
node (`docker compose restart steemvm`). The scripts patch both the `Instructions/` copy and the node home's copy.

`client.toml` ships with `chain-id = "SteemVM-Manaslu-81630"`, `keyring-backend = "test"`,
`node = "tcp://localhost:26657"`, `output = "text"` and `broadcast-mode = "sync"`.

### Settings that matter

| File | Setting | Shipped value | Why |
|---|---|---|---|
| `config.toml` | `moniker` | `your_username` | The node's P2P label only; not your validator identity |
| `config.toml` | `persistent_peers` | three mainnet nodes | Where block sync and state-sync snapshots come from |
| `config.toml` | `[mempool] type` | `"app"` | Required: the node refuses to start with `"flood"` |
| `config.toml` | `[statesync]` | `enable = false`, `trust_period = "168h0m0s"` | See [State Sync](./state-sync.md) |
| `config.toml` | `timeout_commit` | `"6s"` | The block time; keep it |
| `config.toml` | `[tx_index] indexer` | `"kv"` | Transaction queries on this node |
| `config.toml` | `priv_validator_laddr` | `""` | Set only for a remote signer ([KMS](./../security/tendermint-kms.md)) |
| `app.toml` | `minimum-gas-prices` | `"1000000000asteem"` | 1 gwei floor |
| `app.toml` | `pruning` | `"default"` | See [Disk Usage](./disk-usage-configuration.md) |
| `app.toml` | `[state-sync] snapshot-interval` | `1000` (keep 2) | Serve snapshots to new nodes |
| `app.toml` | `[evm] evm-chain-id` | `81630` | Must match the network |
| `app.toml` | `[json-rpc] allow-insecure-unlock` | `false` | Never unlock accounts over RPC |
| `app.toml` | `[json-rpc] enable-custom-js-tracers` | `false` | Callers can't run their own tracer code |
| `app.toml` | `[mempool] max-txs` | `0` | See the note below |

:::note
**`[mempool] max-txs` in `app.toml`.** `steemvmd start` ignores this value: cosmos/evm's start command always sets
`--mempool.max-txs=0`, which enables the app-side EVM mempool that `config.toml`'s `type = "app"` requires. `-1`
would mean "disabled", and passing `-1` as a flag makes the node refuse to start. Leave it at `0`.
See [Mempool](./mempool.md).
:::

## Docker Compose Layout

The repository's `docker-compose.yml` defines the node and the three oracle services:

| Service | Container | Image (default) | Starts with |
|---|---|---|---|
| `steemvm` | `steemvm-node` | `steemblazer/steemvmd:v0.0.8` (`STEEMVM_IMAGE`) | `docker compose up -d` |
| `oracle-go` | `steemvm-oracle-go` | `steemblazer/steemvm-oracle-go:v0.0.9` (`ORACLE_GO_IMAGE`) | `--profile go` |
| `oracle-python` | `steemvm-oracle-python` | `steemblazer/steemvm-oracle-python:v0.0.9` (`ORACLE_PYTHON_IMAGE`) | `--profile python` |
| `oracle-js` | `steemvm-oracle-js` | `steemblazer/steemvm-oracle-js:v0.0.9` (`ORACLE_JS_IMAGE`) | `--profile js` |

- If an image can't be pulled, Compose builds it from the repository (`Dockerfile`, `oracle/*/Dockerfile`).
- The node home is a bind mount of the host's `~/.steemvm` (`STEEMVM_HOME` overrides it) at `/root/.steemvm`, and the
  checkout is mounted at `/workspace`. The oracles keep their state in the named volume `oracle-data` and read
  `oracle/.env`.
- All services use `restart: unless-stopped`.
- The node runs under cosmovisor with `DAEMON_HOME=/root/.steemvm`, `DAEMON_NAME=steemvmd`,
  `DAEMON_RESTART_AFTER_UPGRADE=true`, `DAEMON_ALLOW_DOWNLOAD_BINARIES=false` and `UNSAFE_SKIP_BACKUP=true`.
- The node image's tag stays on the version the chain runs until an upgrade height; the oracle tags move to a new
  release as soon as it is published. Override an image once on the command line
  (`STEEMVM_IMAGE=<repo>:<tag> docker compose up -d steemvm`), never in the repository-root `.env`.

On every start, `docker-entrypoint.sh`:

1. seeds `Instructions/app.toml` and `config.toml` from the `.example` templates if they don't exist;
2. on an empty node home (no `priv_validator_key.json`), runs `steemvmd init` with the chain ID from
   `Instructions/genesis.json` and copies in `genesis.json` (or keeps one a script staged), `app.toml`, `config.toml`
   and `client.toml`;
3. refreshes `cosmovisor/genesis/bin` from the image while cosmovisor still runs the genesis binary, except on a node
   with chain state whose genesis binary is a different version: that node keeps its binary, so a newer image never
   runs early;
4. stages the image's binary in `cosmovisor/upgrades/v<version>/bin`;
5. starts `cosmovisor run start` with the RPC, gRPC (`0.0.0.0:9090`), gRPC-web, REST API and EVM JSON-RPC
   (`0.0.0.0:8545`, WebSocket `0.0.0.0:8546`) servers on, `--json-rpc.api "eth,net,web3,txpool,debug"`,
   `--json-rpc.enable-indexer` and `--json-rpc.allow-insecure-unlock=false`.

Command-line flags win over `app.toml`, so these servers are on even though the template has `[json-rpc] enable =
false`.

:::tip
Start from the shipped templates rather than from the files a bare `steemvmd init` writes. They carry settings the
node needs, such as `[mempool] type = "app"`, `minimum-gas-prices` and the EVM chain ID. `./new-validator.sh
--fix-config` patches known stale values on an existing node.
:::

## Block Time

SteemVM produces a block about every 6 seconds. The `timeout_commit` value in `config.toml` defines how long the node
waits after committing a block before starting on the new height (this gives it a chance to receive some more
precommits, even though it already has +2/3). The shipped value is `"6s"`:

```toml
#######################################################
###         Consensus Configuration Options         ###
#######################################################
[consensus]

# ...

timeout_commit = "6s"
```

Keep the shipped consensus timeouts so your node agrees with the rest of the validator set on timing.

## Gas Price Floor

The chain's EVM gas floor is 1 gwei (`1000000000asteem` per gas). The node's own minimum for transactions it accepts
into its mempool is set in `app.toml`:

```toml
minimum-gas-prices = "1000000000asteem"
```

`steemvmd` also uses this value as its default, so the node never refuses to start for an empty setting. Validator
bridge attestations and name confirmations are fee-exempt and are accepted at zero fee.

## Peers

In `config.toml` you can set your peers. The template ships `persistent_peers` for live mainnet nodes. The field is a
comma separated string of `node-id@ip:port` entries:

```toml
persistent_peers = "11c8b6936ea5ba2f9f102a8dc62c80b731252fc9@57.131.13.43:26656,69992c6fb7310fe8002b33b06bc8e9f4914dec09@45.151.123.214:26656,89af45e442585a00b8a2836680a9f8892497a70d@62.169.19.142:26656"
```

To rebuild the list from the live network, run `./update_peers.sh --restart` from the repository root. It asks
<https://rpc.steemvmscan.com> for its own node and its connected peers, adds a standing list of validator IPs, and
keeps only peers whose p2p port answers from your server. It leaves out your own node, private addresses and
duplicates.

### Sharing your Peer

You can see your node ID with the `comet show-node-id` command:

```bash
docker exec steemvm-node /root/go/bin/steemvmd comet show-node-id --home /root/.steemvm
```

- **Peer Format**: `node-id@ip:port`
- **Example**: `11c8b6936ea5ba2f9f102a8dc62c80b731252fc9@57.131.13.43:26656`

### Healthy peers

The template allows 40 inbound and 10 outbound peers:

```toml
# Maximum number of inbound peers
max_num_inbound_peers = 40

# Maximum number of outbound peers to connect to, excluding persistent peers
max_num_outbound_peers = 10
```

If your node relies on few persistent peers, you can raise these values.

## Ports and APIs

| Port | Service | Shipped setting |
|---|---|---|
| `26656` | CometBFT p2p | Open to the internet |
| `26657` | CometBFT RPC | `127.0.0.1` only in `docker-compose.yml` |
| `1317` | Cosmos REST API | `127.0.0.1` only |
| `9090` | gRPC | `127.0.0.1` only |
| `8545` / `8546` | EVM JSON-RPC (HTTP / WebSocket) | `127.0.0.1` only |

The Docker image starts the node with flags that turn on the gRPC, REST and EVM JSON-RPC servers and bind them inside
the container; `docker-compose.yml` then publishes every port except p2p on `127.0.0.1` only. The JSON-RPC server is
started with the `eth,net,web3,txpool,debug` namespaces and its indexer on. A validator should keep these ports
private. To serve them publicly, run a separate full node behind a TLS reverse proxy (`Instructions/nginx.conf`, and
section 12 of the validator guide).

The `debug_*` methods are expensive and a DoS vector on a public endpoint. Custom JavaScript tracers are off unless
`[json-rpc] enable-custom-js-tracers = true` in `app.toml`; keep it `false` on any node serving the public.

## EIP-155 Replay Protection

EIP-155 signed transactions include the chain ID (`81630` on SteemVM), so they can't be replayed on another chain.
The node's JSON-RPC server rejects unprotected (non EIP-155) transactions unless you opt in, in `app.toml`:

```toml
[json-rpc]

# AllowUnprotectedTxs restricts unprotected (non EIP-155 signed) transactions to be submitted via
# the node's RPC.
allow-unprotected-txs = false  # the shipped value
```

Leave it `false` unless you have a specific reason, such as relaying a pre-signed deployment transaction.

More information about EIP-155 can be found here: [EIP-155: Replay Protection](/protocol/concepts/replay-protection).
