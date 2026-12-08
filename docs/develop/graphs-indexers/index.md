# Graphs Indexers

A graph indexer allows developers to efficiently query the network for information about transactions, addresses, and
other data stored on the blockchain. This enables developers to build decentralized applications that can access and
display the data in a meaningful way, without having to search through the entire blockchain for each query.

For example, a graph indexer could be used to search for all transactions associated with a particular address or to
find all transactions that include a specific token. This type of indexing can greatly improve the speed and efficiency
of decentralized applications and make it easier for users to access and analyze the data stored on the blockchain.

## List of Graph Indexers

No third-party indexing service officially supports SteemVM at this time. The options below exist today.

### Mainnet

| Service | Description | Support | Links & Features |
| ------- | ----------- | ------- | ---------------- |
| **[SVM EVM Scan API](https://evmscan.steemvmscan.com/api-docs)** | The EVM explorer is a Blockscout instance that has indexed every SteemVM EVM block, transaction, log, token and contract. Its APIs are public. | `evm` | <ul><li>Etherscan-compatible API: `https://evmscan.steemvmscan.com/api` (e.g. `?module=account&action=txlist&address=0x…`)</li><li>REST API: `https://evmscan.steemvmscan.com/api/v2/…`</li><li>GraphQL: `https://evmscan.steemvmscan.com/api/v1/graphql`</li><li>[API docs](https://evmscan.steemvmscan.com/api-docs)</li></ul> |
| **Your own node with the EVM indexer** | `steemvmd` can keep its own index of EVM transactions and logs (`[json-rpc] enable-indexer`), which speeds up transaction lookups over JSON-RPC (for example `eth_getTransactionByHash` and `eth_getTransactionReceipt`). Nodes started from the SteemVM Docker image run with `--json-rpc.enable-indexer` already. | `evm` | <ul><li>[Run a node](/validate/mainnet)</li><li>[Ethereum JSON-RPC](/develop/api/ethereum-json-rpc)</li><li>Use a non-pruning node if you need historical state</li></ul> |
| **Cosmos REST, gRPC and CometBFT RPC** | Bridge deposits and withdrawals, name records, staking, governance and price-feed data live in Cosmos modules. Query them directly, or index the CometBFT block results and events from your own node. | `cosmos` | <ul><li>[Networks](/develop/api/networks)</li><li>[Cosmos gRPC](/develop/api/cosmos-grpc)</li><li>[CometBFT RPC](/develop/api/tendermint-rpc)</li></ul> |
| **Generic EVM indexers** | Self-hosted indexing frameworks that only need a standard Ethereum JSON-RPC endpoint (for example subgraph-style or event-log indexers) work with any EVM JSON-RPC, so they can be pointed at `https://evm.steemvmscan.com` or your own node. They are not officially supported by SteemVM. | `evm` | <ul><li>Chain ID `81630`</li><li>For heavy indexing, use your own node rather than the public endpoint</li></ul> |

## Tips for indexing SteemVM

- SteemVM blocks are final as soon as they are committed (CometBFT consensus), so indexers need no reorg handling or
  confirmation depth.
- Blocks come about every 6.5 seconds.
- `eth_getLogs` is limited to 10,000 blocks per query and 10,000 logs per response on default node settings
  (`block-range-cap`, `logs-cap`). Page through larger ranges.
- Bridge events (deposits minted, withdrawals requested) are Cosmos events of the `steembridge` module. Withdrawals
  and name confirmations made through the `steembridge` precompile also emit EVM logs at
  `0x0000000000000000000000000000000000000900`, which EVM indexers can pick up:

  | Event | `topic0` |
  | --- | --- |
  | `BridgeOutRequested(address,string,uint256,string,uint64)` | `0xd342ab50d589bffc990aa7377b1d2fc268541bfdf87a84242ba3924e3135b794` |
  | `NameConfirmed(address,uint64,string)` | `0x5ccb68f7303178e6427133b1882b36dd43a15812a4efd006560753bfe58a1ae1` |

- Cosmos transactions (staking, governance, `steemvmd tx steembridge …`) and the bridge's mints, refunds and fee
  split happen outside the EVM. They change balances without an EVM transaction or log, so an index built only from
  EVM logs and traces will not explain every balance change. Index the CometBFT `block_results` events too, or read
  balances directly.
- Price-feed updates are the Cosmos event `exchange_rate_update` (attributes `pair`, `exchange_rate`), emitted in
  the last block of each 600-block vote period.
