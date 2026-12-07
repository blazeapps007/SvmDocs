---
sidebar_position: 3
---

# Cosmos gRPC & REST

## Cosmos gRPC

SteemVM exposes gRPC endpoints for all the integrated Cosmos SDK, cosmos/evm and ibc-go modules, plus its own
modules: `steemvm.steembridge.v1` (bridge, name service, bridge statistics), `steemvm.oracle.data.v1` (price feed)
and `steemvm.steemvm.v1` (a params placeholder). The `x/oracle` slashing engine (`steemvm.oracle.v1`) has no query
service. This makes it easier for wallets, block explorers and oracle clients to interact with the Proof-of-Stake
logic and native Cosmos transactions and queries.

The gRPC server listens on port `9090` (`[grpc]` in `app.toml`). There is no public gRPC endpoint: run your own node
to use it. Server reflection is on, so you can list and call services with
[grpcurl](https://github.com/fullstorydev/grpcurl):

```bash
# list the bridge module's query methods
grpcurl -plaintext localhost:9090 list steemvm.steembridge.v1.Query

# bridge totals: minted, burned and net outstanding (in asteem)
grpcurl -plaintext localhost:9090 steemvm.steembridge.v1.Query/BridgeStatistics
```

The protobuf definitions of the SteemVM modules are in the
[`proto/`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/proto) folder of the
repository. A full list of every query and message service, with REST paths, is in
[`docs/GRPC_AND_REST_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/GRPC_AND_REST_REFERENCE.md).

## Cosmos HTTP REST (gRPC-Gateway)

[gRPC-Gateway](https://grpc-ecosystem.github.io/grpc-gateway/) reads a gRPC service definition and
generates a reverse-proxy server which translates RESTful JSON API into gRPC. With gRPC-Gateway,
users can use REST to interact with the Cosmos gRPC service. The REST server listens on port `1317`
(`[api]` in `app.toml`) and the public endpoint is `https://api.steemvmscan.com`. The REST API has no
Swagger UI (`swagger = false`); see the [clients table](./index.mdx#clients) for the other APIs.

The same query as above, over REST:

```bash
curl https://api.steemvmscan.com/steemvm/steembridge/v1/bridge_statistics

{"total_minted_asteem":"94975491000000000000000","total_burned_asteem":"1529668000000000000000","net_outstanding":"93445823000000000000000"}
```

A few more examples against the public endpoint:

```bash
# bridge module params (fees, timeouts, the Steem anchor block)
curl https://api.steemvmscan.com/steemvm/steembridge/v1/params

# all finalized oracle prices (STEEM/USD_External, SBD/USD_External, STEEM/SBD_Internal, Price_Feed)
curl https://api.steemvmscan.com/steemvm/oracle/data/v1/exchange_rates

# EVM params: evm_denom, active_static_precompiles, history_serve_window
curl https://api.steemvmscan.com/cosmos/evm/vm/v1/params

# current EIP-1559 base fee (1 gwei floor)
curl https://api.steemvmscan.com/cosmos/evm/feemarket/v1/base_fee

# asteem total supply
curl "https://api.steemvmscan.com/cosmos/bank/v1beta1/supply/by_denom?denom=asteem"
```

:::note
The public REST node is pruned, so queries for old heights (`x-cosmos-block-height` header) fail with
`version does not exist`. Run a node with `pruning = "nothing"` if you need historical state.
:::
