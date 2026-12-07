---
sidebar_position: 10
---

# Pending State

When a transaction is submitted to an Ethereum network, it first goes into the pending state, waiting to be included in
a block. On Ethereum, a transaction can stay pending for a long time if its gas price is low and block producers are
busy with better-paying transactions.

While a transaction is pending, its sender can replace it by sending another transaction with the same nonce
(and a higher fee).

## Prerequisite Readings

- [Cosmos SDK Mempool](https://docs.cosmos.network/sdk/v0.53/build/building-apps/app-mempool)

## SteemVM vs Ethereum

Ethereum blocks have probabilistic finality: a block becomes less likely to be reverted as more blocks are added on
top of it, and nodes keep a notion of a "pending block" that they are building.

SteemVM uses [CometBFT](https://docs.cometbft.com/) consensus, which gives **instant finality**: once a block is
committed (about every 6 seconds), it is final. There are no reorganisations to wait out, and most transactions are
included in the very next block. Wallets and contracts can treat one confirmation as final.

Pending transactions live in each node's mempool. SteemVM uses cosmos/evm's EVM-aware application mempool
(CometBFT's `mempool.type = "app"`), which behaves like go-ethereum's transaction pool for Ethereum transactions:

* transactions are ordered by nonce per sender, and by fee across senders;
* a transaction with a nonce gap waits in a queue until the missing nonce arrives;
* a pending transaction can be replaced by one with the same nonce and a fee at least 10% higher
  (`price-bump = 10`);
* a transaction that stays in the pool too long is dropped (`lifetime = "3h0m0s"`).

These limits are set per node in the `[evm.mempool]` section of `app.toml`:

```toml
[evm.mempool]
  account-queue = 64
  account-slots = 16
  global-queue = 1024
  global-slots = 5120
  lifetime = "3h0m0s"
  price-bump = 10
  price-limit = 1
```

Because SteemVM's blocks have unlimited gas and the base fee stays at 1 gwei, transactions rarely wait.

## Pending State Queries

Queries for the `pending` block tag account for the unconfirmed transactions in the queried node's mempool.
Pending state is therefore subjective: the same query sent to two different nodes can give different results.

You can see the size of a node's pool with `txpool_status` (the `txpool` namespace is enabled on SteemVM's Docker
nodes and on the public endpoint):

```bash
curl -s -X POST -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"txpool_status","params":[],"id":1}' \
  https://evm.steemvmscan.com
```

### JSON-RPC Calls on Pending Transactions

These [JSON-RPC methods](/develop/api/ethereum-json-rpc/methods) accept the `pending` block tag or return
pending transactions:

- `eth_getBalance`
- `eth_getTransactionCount` (use `pending` to get the next nonce to use)
- `eth_getBlockTransactionCountByNumber`
- `eth_getBlockByNumber`
- `eth_getTransactionByHash`
- `eth_getTransactionByBlockNumberAndIndex`
