---
sidebar_position: 6
---

# Metrics

A SteemVM node can expose metrics from three layers, all in the [Prometheus](https://prometheus.io/) format:

* **CometBFT** (consensus, peers, mempool, block sync) — configured in `config.toml`
* **Cosmos SDK telemetry** (modules, including the EVM and fee market) — configured in `app.toml`
* **go-ethereum metrics** (EVM internals, and optionally the JSON-RPC server) — configured in `app.toml`

All of them are **off** in SteemVM's configuration templates
([`Instructions/config.toml.example`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/config.toml.example)
and
[`Instructions/app.toml.example`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/app.toml.example)).
Using the metrics you can, for example, watch block times and peer counts or display them in a
[Grafana](https://grafana.com/) dashboard.

:::tip
The Docker Compose setup publishes only the P2P port publicly and the API/RPC ports on `127.0.0.1`.
It does not publish any metrics port. If Prometheus runs outside the container, add the port to `docker-compose.yml`
bound to `127.0.0.1` (or scrape over a private network). Never expose metrics to the internet.
:::

## CometBFT metrics

In `~/.steemvm/config/config.toml`:

```toml
[instrumentation]
prometheus = true
prometheus_listen_addr = ":26660"
namespace = "cometbft"
```

After a restart, metrics are served at `http://<node>:26660/metrics`, with names prefixed `cometbft_`
(for example `cometbft_consensus_height`, `cometbft_p2p_peers`). See the
[CometBFT metrics documentation](https://docs.cometbft.com/v0.38/explanation/core/metrics) for the full list.

## Cosmos SDK telemetry

In `~/.steemvm/config/app.toml`:

```toml
[telemetry]
  enabled = true
  prometheus-retention-time = 60
```

`prometheus-retention-time` must be greater than 0 to enable the Prometheus sink.
The metrics are then served by the REST API server (port `1317`, which must be enabled under `[api]`) at:

```bash
curl "http://localhost:1317/metrics?format=prometheus"
```

See the [Cosmos SDK telemetry documentation](https://docs.cosmos.network/sdk/v0.53/learn/advanced/telemetry)
for the standard SDK metrics.

### EVM metrics

The cosmos/evm modules (v0.7.5) report these metrics through SDK telemetry:

| Metric                                      | Description                                                      | Unit  | Type    |
| :------------------------------------------ | :--------------------------------------------------------------- | :---- | :------ |
| `feemarket_base_fee`                        | Base fee of the current block (EIP-1559)                         | token | gauge   |
| `feemarket_block_gas`                       | Gas wanted by the transactions of the block                      | gas   | gauge   |
| `tx_msg_ethereum_tx_total`                  | Number of Ethereum transactions processed by the EVM            | tx    | counter |
| `tx_msg_ethereum_tx_gas_used_total`         | Gas used by Ethereum transactions                                | gas   | counter |
| `tx_msg_ethereum_tx_gas_limit_per_gas_used` | Ratio of a transaction's gas limit to the gas it actually used   | ratio | gauge   |

The `tx_msg_ethereum_tx_*` metrics carry the labels `tx_type` (the Ethereum transaction type: 0, 1, 2…) and
`execution` (`create` for contract deployments, `call` otherwise).

With SteemVM's 1 gwei gas floor and unlimited block gas, `feemarket_base_fee` stays at `1000000000` (1 gwei).

## go-ethereum metrics

When SDK telemetry is enabled, the node also starts go-ethereum's metrics server on `geth-metrics-address`
(default `127.0.0.1:8100`), serving Prometheus metrics at `/metrics`:

```toml
[evm]
  geth-metrics-address = "127.0.0.1:8100"
```

The JSON-RPC server has its own metrics endpoint on `metrics-address` (default `127.0.0.1:6065`) under `[json-rpc]`.
It starts only when JSON-RPC is enabled **and** the node is started with the `--metrics` flag
(`steemvmd start --metrics`); the setting cannot be turned on from `app.toml` alone.

## SteemVM-specific monitoring

SteemVM's own modules (bridge, price feed, oracle slashing) don't emit custom telemetry.
Watch them through queries and events instead, for example:

* `steemvmd query steembridge params` and the `steembridge` queries for deposits and withdrawals
* the oracle client's logs, for example `docker compose logs -f oracle-go` (or `oracle-python` / `oracle-js`)
* validator signing info: `steemvmd query slashing signing-info "$(steemvmd comet show-validator)"`
