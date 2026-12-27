---
sidebar_position: 5
---

# Run a Public RPC Node

A validator should keep its RPC, REST, gRPC and EVM JSON-RPC ports private. To serve them to the public, run a
separate full node that holds **no** account keys and never validates. The chain repository has a ready-made setup
for that in `rpc-node/`, and an nginx configuration in `Instructions/nginx.conf`.

The network's own public endpoints are listed in [Networks](/develop/api/networks); you don't need your own node to use
them.

## The `rpc-node` Compose Project

```bash
docker compose -f rpc-node/docker-compose.yml up -d
docker logs -f steemvm-rpc
```

What `rpc-node/start.sh` does on every start:

- refuses to start if any `keyring-*` directory appears in its home (a public RPC node must hold no keys);
- on an empty home, runs `steemvmd init` and copies `Instructions/genesis.json`;
- re-applies `Instructions/app.toml.example` and `config.toml.example`, with `allow-insecure-unlock = false`,
  `pruning = "nothing"` (all states kept), its own `persistent_peers` list and the moniker `steemvm-rpc`;
- writes a `client.toml` with `keyring-backend = "memory"`;
- starts `steemvmd` directly (log level `warn`, override with `LOG_LEVEL`) with the REST, gRPC and EVM JSON-RPC
  servers on, the `eth,net,web3,txpool,debug` namespaces, the EVM indexer, and WebSocket origins `*`.

Details of the Compose project:

| Setting | Value |
|---|---|
| Image | `${RPC_IMAGE:-steemblazer/steemvmd:v0.0.9}` |
| Container | `steemvm-rpc` |
| Node home | the named volume `steemvm-rpc-home` |
| Ports | `8545`, `8546`, `26657`, `1317`, `9090`, all on `127.0.0.1` only; no p2p port is published |
| Logs | `json-file`, 50 MB × 3 files |

It runs without cosmovisor. At an upgrade height the node stops: set `RPC_IMAGE` to the new release's image and run
`docker compose -f rpc-node/docker-compose.yml up -d` again. An empty volume starts at genesis, so run it with
`RPC_IMAGE=steemblazer/steemvmd:v0.0.8` until it halts at block 595,320, then on the default v0.0.9.

:::warning
The RPC node publishes the same localhost ports as the validator's `docker-compose.yml`, so the two can't run on the
same host as shipped. Never put a validator's key, home or `priv_validator_key.json` in the RPC node's volume.
:::

## Local Snapshots

From `release/v0.0.9a` on, `rpc-node/snapshot.sh` saves the node's whole chain history to one file and puts it back. That
takes minutes, while a replay from genesis takes hours. Run it from the repository root:

```bash
./rpc-node/snapshot.sh take             # the node pauses for a few seconds
./rpc-node/snapshot.sh list
./rpc-node/snapshot.sh restore <file>
```

- The files go to `rpc-node/snapshots/`, which git and Docker ignore. In December 2026 one was 5.6 GB, for 13.5 GB of
  chain data. While it's packed, keep as much space free as the chain data takes.
- `restore` also works when the container and the volume are gone. The node then catches up from its peers.
- Data that was in the volume before a restore stays there as `.before-restore`. Delete it before the next restore.
- A snapshot holds no keys and no settings. It needs the image of the version the chain ran at that block, so take a new
  one after each upgrade.
- Old files aren't deleted. Keep a copy on another disk: a snapshot on the same disk doesn't help when that disk fails.

## TLS Reverse Proxy with nginx

`Instructions/nginx.conf` maps one subdomain to each local port:

| Public host | Backend | Purpose |
|---|---|---|
| `evm.<domain>` | `127.0.0.1:8545` | EVM JSON-RPC (HTTP) |
| `evm-ws.<domain>` | `127.0.0.1:8546` | EVM JSON-RPC (WebSocket) |
| `rpc.<domain>` | `127.0.0.1:26657` | CometBFT RPC, including `/websocket` |
| `api.<domain>` | `127.0.0.1:1317` | Cosmos REST |
| `grpc.<domain>` | `127.0.0.1:9090` | gRPC (commented out by default) |

You need DNS records for each subdomain pointing at the host and ports 80 and 443 open. On Debian or Ubuntu:

```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
sudo cp Instructions/nginx.conf /etc/nginx/conf.d/steemvm.conf
sudo sed -i 's/example\.com/<your-domain>/g' /etc/nginx/conf.d/steemvm.conf
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d evm.<your-domain> -d evm-ws.<your-domain> -d rpc.<your-domain> -d api.<your-domain> \
  --redirect --agree-tos -m <your-email> --no-eff-email
sudo certbot renew --dry-run
```

The configuration rate-limits each client IP (`limit_req_zone ... rate=25r/s`, burst 50). Adjust it to your capacity.

## Hardening a Public Endpoint

- `debug_*` JSON-RPC methods (for example `debug_traceTransaction`) are expensive. Explorers need them; for everyone
  else, consider blocking them at the proxy.
- Keep `[json-rpc] enable-custom-js-tracers = false` (the default from v0.0.9), so callers can't run their own tracer
  code. Built-in tracers such as `callTracer` still work.
- The shipped configs set `cors_allowed_origins = ["*"]` for CometBFT RPC and `enabled-unsafe-cors = true` for REST.
  That suits a permissionless public endpoint; review it if you want to restrict access.
- Validators and the setup scripts read `/status` from `https://rpc.steemvmscan.com` by default
  (`SEED_RPC`, `PEERS_RPC`). If you run a seed RPC for other validators, serve `rpc.<domain>` over TLS and point those
  variables at it.
