---
sidebar_position: 2
---

# EIP-155: Replay Protection

[EIP-155](https://eips.ethereum.org/EIPS/eip-155) is an Ethereum Improvement Proposal that introduced a simple replay
protection mechanism: the chain ID is included in the signed transaction data.
This was necessary because Ethereum transactions use hex addresses, which are the same on every EVM network.
Without it, a single signed transaction could be valid on several networks, for example a token transfer
signed for one chain could be "replayed" on another.

Cosmos SDK chains sign over their Cosmos chain ID (`SteemVM-Manaslu-81630` on SteemVM), so Cosmos transactions are
inherently tied to one chain. But SteemVM also accepts Ethereum transactions, and for those, EIP-155 matters again.

SteemVM's EIP-155 chain ID is **81630** (`0x13ede`). See [Chain ID](./chain-id.mdx).

## How SteemVM applies it

* A transaction signed with EIP-155 (every modern wallet does this) is only valid for chain ID 81630.
  A transaction signed for another chain ID fails signature verification on SteemVM, and vice versa.
* **Unprotected** transactions, legacy transactions signed without a chain ID, are refused by the node's JSON-RPC
  server: `allow-unprotected-txs = false` in the `[json-rpc]` section of `app.toml`. This is the default in
  cosmos/evm and in SteemVM's configuration template.

```toml
[json-rpc]
  allow-unprotected-txs = false
```

:::note
In cosmos/evm v0.7, whether unprotected transactions are accepted is a **per-node** JSON-RPC setting. There is no
on-chain `allow_unprotected_txs` parameter in the EVM module any more. Keep the setting `false` on any node you run,
and never sign unprotected transactions: one could be replayed wherever the same account has the same nonce.
:::

:::warning
**Local chains use the same EVM chain ID.** The EVM chain ID 81630 is a constant in `steemvmd`, so a local or test
chain started with `steemvmd` (or `ignite chain serve`) also uses 81630. EIP-155 therefore does **not** protect you
between a local chain and mainnet: a transaction signed on a local chain can be replayed on mainnet if the sender
has the same nonce there. Only use throwaway keys on local and test chains.
:::

## Configuring Replay Protection

Each node operator decides whether their node's JSON-RPC server accepts unprotected transactions, with
`allow-unprotected-txs` in `app.toml` (see [node configuration](/validate/setup-and-configuration/configuration)).
There is no reason to turn it on for SteemVM: wallets and libraries sign with EIP-155 by default.
