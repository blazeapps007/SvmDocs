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
persistent_peers = "11c8b6936ea5ba2f9f102a8dc62c80b731252fc9@57.131.13.43:26656,69992c6fb7310fe8002b33b06bc8e9f4914dec09@45.151.123.214:26656"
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
