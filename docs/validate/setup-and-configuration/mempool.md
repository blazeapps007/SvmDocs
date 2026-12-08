---
sidebar_position: 5
---

# Mempool

Learn how the SteemVM mempool works and how to configure it.

## The App-Side Mempool

The mempool holds uncommitted transactions that are not yet included in a block. CometBFT's default mempool
(`"flood"`) is a first-in-first-out list that CometBFT manages itself. SteemVM doesn't use it.

SteemVM runs the EVM-aware **application-side mempool** of [cosmos/evm](https://github.com/cosmos/evm) (wired in
`app/evm.go`, `configureEVMMempool`). cosmos/evm requires this mempool as of v0.7.0. The application, not CometBFT,
stores the pending transactions and builds block proposals from them:

- **EVM transactions** go to an Ethereum-style transaction pool. Transactions are kept per sender in nonce order: a
  transaction with a nonce gap waits in a queue until the missing nonces arrive, and a pending transaction can be
  replaced by one with the same nonce and a high enough fee bump.
- **Cosmos transactions** (staking, governance, bridge attestations, price votes) go to a separate Cosmos pool.
- **Block proposals.** When the node proposes a block, it re-runs the full ante checks on every transaction at the
  proposal's own height and time (from v0.0.9). A transaction that has expired since it entered the mempool is no
  longer proposed.

SteemVM supports [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559) EVM transactions through its
[feemarket module](/protocol/modules/feemarket): a base fee plus a priority tip. The block gas limit is
unlimited (`max_gas = -1`), so the base fee stays at the 1 gwei floor.

## Configuration

### `config.toml`

The node must tell CometBFT that the application owns the mempool:

```toml
#######################################################
###          Mempool Configuration Option          ###
#######################################################
[mempool]

#  - "app"   : required as of cosmos/evm v0.7.0 when the app wires its own
#  EVM-aware mempool ("Krakatoa", see app/evm.go's configureEVMMempool) — this
#  app always does.
type = "app"
```

`steemvmd` writes `type = "app"` in a freshly generated `config.toml`, and the shipped
`Instructions/config.toml.example` has it too. With any other value the node refuses to start:

```text
EVM mempool enabled, but comet-bft has invalid config.toml:mempool.type (want 'app', got 'flood')
```

An older `config.toml` carried over from another setup can still say `"flood"`. Fix it in place with:

```bash
./new-validator.sh --fix-config
```

It patches `type = "flood"` to `type = "app"` in the node home's and the `Instructions/` copy of `config.toml`,
touching nothing else, and restarts the node.

Keep `broadcast = true` (the shipped value) so your node gossips the transactions it receives to its peers.

### `app.toml`

The EVM pool's limits live in `app.toml`. The shipped values:

```toml
[evm]
  min-tip = 0

  [evm.mempool]
    account-queue = 64
    account-slots = 16
    global-queue = 1024
    global-slots = 5120
    lifetime = "3h0m0s"
    price-bump = 10
    price-limit = 1
```

| Setting | Meaning |
|---|---|
| `price-limit` | Minimum gas price (in wei) to enforce for acceptance into the pool |
| `price-bump` | Minimum price bump, in percent, to replace an already pending transaction with the same nonce |
| `account-slots` | Executable transaction slots guaranteed per account |
| `global-slots` | Maximum executable transaction slots for all accounts |
| `account-queue` | Maximum non-executable (nonce-gapped) transaction slots per account |
| `global-queue` | Maximum non-executable transaction slots for all accounts |
| `lifetime` | Maximum time a non-executable transaction stays queued |
| `min-tip` (`[evm]`) | Minimum priority fee for the mempool |

Independently of these, the node rejects transactions below its `minimum-gas-prices` (`1000000000asteem`, 1 gwei),
except the fee-exempt validator attestations and name confirmations.

`app.toml` also has a top-level `[mempool]` section with `max-txs = 0`. `steemvmd start` ignores it: cosmos/evm's
start command always sets `--mempool.max-txs=0`, which enables the app-side mempool that `config.toml`'s
`type = "app"` requires. `-1` would mean "disabled", and passed as a flag (`--mempool.max-txs=-1`) it makes the node
refuse to start. Leave it at `0`.

:::tip
Remember to **restart** the node for the changes to take effect.
:::

## Inspecting the Mempool

The Docker image enables the `txpool` JSON-RPC namespace, so on your own node you can query pending EVM transactions:

```bash
curl -s -X POST -H 'Content-Type: application/json' \
  --data '{"jsonrpc":"2.0","method":"txpool_status","params":[],"id":1}' http://localhost:8545
```

Because the pool is cosmos/evm's own mempool rather than go-ethereum's, treat the `txpool_*` answers as a best-effort
view of it.

## Resources

More detailed information can be found here:

- [cosmos/evm](https://github.com/cosmos/evm) (releases and changelog)
- [CometBFT documentation](https://docs.cometbft.com/)
- [EIP-1559: Fee market change for ETH 1.0 chain](https://eips.ethereum.org/EIPS/eip-1559)
- [EIP-1559 FAQ](https://notes.ethereum.org/@vbuterin/eip-1559-faq)
