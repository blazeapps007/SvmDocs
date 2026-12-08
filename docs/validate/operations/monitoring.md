---
sidebar_position: 2
---

# Monitoring

A SteemVM validator can lose stake in two ways: the node stops signing blocks (downtime, judged over 100 blocks), or
the oracle client stops doing its duty (judged once per x/oracle slash window). Watch both. This page lists what to
check and the commands to check it with; wire them into whatever alerting you use.

## What to Watch

| Check | Healthy | Command |
|---|---|---|
| Node container is up | `Up`, not restarting | `docker ps --filter name=steemvm-node` |
| Node is synced | `"catching_up": false` | `/status` on port 26657, see [Node Health](#node-health) |
| Height is rising | Grows by about 10 per minute | `/status` on port 26657 |
| Peers | A few or more | `/net_info` on port 26657 |
| Validator bonded, not jailed | `BOND_STATUS_BONDED`, `jailed: false` | `steemvmd query staking validator <steemvaloper-address>` |
| Missed blocks | `missed_blocks_counter` low | `steemvmd query slashing signing-info <consensus-pubkey>` |
| Oracle container is up | One `steemvm-oracle-*` container, `Up` | `docker ps --filter name=steemvm-oracle` |
| Oracle scan cursor | Within a few minutes of Steem's last irreversible block | see below |
| Price votes | Your vote is present each period | `steemvmd query oracledata aggregate-vote <steem1-address>` |
| Liquid STEEM on the validator account | At least 1 STEEM | `steemvmd query bank balances <steem1-address>` |
| Steem Resource Credits | Enough for `account_update2` votes | Any Steem wallet or RC tool |
| Disk space | Room to grow | `df -h /` and `du -sh ~/.steemvm/data` |
| Upgrade plan | Staged before the height | `curl -s localhost:1317/cosmos/upgrade/v1beta1/current_plan` |

With Docker, prefix `steemvmd` with `docker exec steemvm-node /root/go/bin/`. The consensus public key comes from
`steemvmd comet show-validator --home /root/.steemvm`.

## Node Health

```bash
curl -s http://localhost:26657/status | jq '.result.sync_info | {latest_block_height, latest_block_time, catching_up}'
curl -s http://localhost:26657/net_info | jq '.result.n_peers'
```

Alert when the height stops rising for more than a minute or two, or when `latest_block_time` is more than about a
minute old. A node that signs fewer than 50 of the last 100 blocks is jailed for downtime and slashed 1%; at 6-second
blocks that takes about 5 minutes of missed signatures.

Your validator's signing record:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query slashing signing-info \
  "$(docker exec steemvm-node /root/go/bin/steemvmd comet show-validator --home /root/.steemvm)"
```

## Oracle Health

The oracle's log is the first place to look:

```bash
docker compose logs --since 30m oracle-go | grep -E 'heartbeat|attest|price|svm.bank|ERROR|error'
```

The Go client logs a `steem oracle heartbeat` with `last_scanned_block`. All three clients keep the cursor in the
`oracle-data` volume, in the same format:

```bash
docker exec steemvm-oracle-go cat /oracle-data/steem_relayer_state.json     # or steemvm-oracle-python / -js
```

Compare it with Steem's last irreversible block:

```bash
curl -s https://api.steemit.com -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"condenser_api.get_dynamic_global_properties","params":[]}' \
  | jq '.result.last_irreversible_block_num'
```

Steem produces a block every 3 seconds. A healthy oracle polls every 15 seconds (`ORACLE_POLL_INTERVAL`) and stays
within a few blocks. Alert when the gap exceeds a few hundred blocks: an oracle that lags attests bridge events after
their grace period, and they count as misses. `./unjail.sh --install-cron` also catches up a bonded validator's oracle
that falls more than 1,200 Steem blocks (about an hour) behind.

Price feed: each vote period is 600 blocks (about an hour). Check that your vote is on chain:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query oracledata aggregate-vote <steem1-address>
docker exec steemvm-node /root/go/bin/steemvmd query oracledata exchange-rates
```

The `validator` argument is your `steem1…` account address, not the `steemvaloper1…` address.

Bridge: pending deposits that don't resolve, and the bridge's totals:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query steembridge pending-deposits
docker exec steemvm-node /root/go/bin/steemvmd query steembridge requested-withdrawals
docker exec steemvm-node /root/go/bin/steemvmd query steembridge bridge-statistics
```

## A Simple Cron Check

A minimal check that logs a line when something is wrong. Adapt the alert (mail, a chat webhook) to your setup:

```bash
#!/usr/bin/env bash
# /usr/local/bin/steemvm-check.sh, run from cron every few minutes
set -u
cu="$(curl -fsS -m 10 http://localhost:26657/status | jq -r '.result.sync_info.catching_up' 2>/dev/null)"
[ "$cu" = "false" ] || echo "$(date -u +%FT%TZ) node not synced or unreachable (catching_up=$cu)"
docker ps --format '{{.Names}}' | grep -q '^steemvm-oracle-' || echo "$(date -u +%FT%TZ) no oracle container running"
```

`unjail.sh --install-cron` is a complement, not a replacement: it acts on jails and oracle lag, but tells you nothing
about a node that is down.

## Metrics

The shipped templates leave metrics off:

- `config.toml`: `[instrumentation] prometheus = false`, `prometheus_listen_addr = ":26660"` (CometBFT metrics);
- `app.toml`: `[telemetry] enabled = false` (Cosmos SDK telemetry);
- `app.toml`: `[json-rpc] metrics-address = "127.0.0.1:6065"` and `[evm] geth-metrics-address = "127.0.0.1:8100"`.

`docker-compose.yml` doesn't publish these ports. To scrape them with Prometheus, enable them in the node home's
config files, publish the port in `docker-compose.yml` bound to `127.0.0.1` or a private interface, and restart the
node. See [Metrics](/protocol/metrics) for what the chain exposes.

## Explorers and Public Endpoints

- Cosmos explorer: <https://steemvmscan.com> (validators, jails, proposals)
- EVM explorer: <https://evmscan.steemvmscan.com>
- Project site with supply and `svm.bank` reserves: <https://svmapp.com>
- Public CometBFT RPC: <https://rpc.steemvmscan.com>, REST: <https://api.steemvmscan.com>

Compare your node's height with the public RPC's to spot a node that has stalled while still answering:

```bash
curl -s https://rpc.steemvmscan.com/status | jq -r .result.sync_info.latest_block_height
```
