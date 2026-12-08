---
sidebar_position: 1
---

# Ethereum JSON-RPC

The JSON-RPC server provides an API that allows you to connect to the SteemVM blockchain and interact with the EVM.
This gives you direct access to reading Ethereum-formatted transactions or sending them to the network, which
otherwise wouldn't be possible on a Cosmos chain such as SteemVM. The server comes from
[cosmos/evm](https://github.com/cosmos/evm) (v0.7.5 in SteemVM v0.0.9) and is compatible with go-ethereum's
JSON-RPC, so MetaMask, ethers.js, viem, web3.js, Hardhat and Foundry work against it unchanged.

[JSON-RPC](http://www.jsonrpc.org/specification) is a stateless, light-weight remote procedure call (RPC) protocol. It
defines several data structures and the rules around their processing. JSON-RPC is provided on multiple transports.
SteemVM supports JSON-RPC over HTTP (port `8545`) and WebSocket (port `8546`). Transports must be enabled through
command-line flags or through the `[json-rpc]` section of `app.toml`. It uses JSON
([RFC 4627](https://www.ietf.org/rfc/rfc4627.txt)) as data format.

| Network | HTTP | WebSocket | EVM chain ID |
| ------- | ---- | --------- | ------------ |
| Mainnet (public) | `https://evm.steemvmscan.com` | `wss://evm-ws.steemvmscan.com` | `81630` (`0x13ede`) |
| Your own node | `http://localhost:8545` | `ws://localhost:8546` | `81630` (`0x13ede`) |

More on Ethereum JSON-RPC:

- [Ethereum JSON-RPC API](https://ethereum.org/en/developers/docs/apis/json-rpc/)
- [Geth JSON-RPC Server](https://geth.ethereum.org/docs/interacting-with-geth/rpc)
- [Ethereum's PubSub JSON-RPC API](https://geth.ethereum.org/docs/interacting-with-geth/rpc/pubsub)

:::note
SteemVM's own from-source reference, including the custom precompiles and a Foundry/Hardhat quickstart, is
[`docs/EVM_JSONRPC_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/EVM_JSONRPC_REFERENCE.md)
in the SteemVM repository.
:::

## JSON-RPC over HTTP

SteemVM supports most of the standard web3 JSON-RPC APIs to connect with existing Ethereum-compatible web3 tooling
over HTTP. Ethereum JSON-RPC APIs use a namespace system. RPC methods are grouped into several categories depending on
their purpose. All method names are composed of the namespace, an underscore, and the actual method name within
the namespace. For example, the `eth_call` method resides in the `eth` namespace. Access to RPC methods can be enabled
on a per-namespace basis with `api` under `[json-rpc]` in `app.toml` or the `--json-rpc.api` flag.

Which namespaces are on depends on how the node was started:

- **`app.toml` template** (`Instructions/app.toml.example`, also the cosmos/evm default): `api = "eth,net,web3"`,
  and the server itself is off (`enable = false`). A bare `steemvmd start` with this file serves no JSON-RPC.
- **Docker node** (`docker compose up -d`): the image's `docker-entrypoint.sh` overrides the file with
  `--json-rpc.enable --json-rpc.api "eth,net,web3,txpool,debug" --json-rpc.enable-indexer`, so five namespaces are
  on, published on the host at `127.0.0.1:8545` (HTTP) and `127.0.0.1:8546` (WebSocket).
- **Public endpoints** (`https://evm.steemvmscan.com`, `wss://evm-ws.steemvmscan.com`): `eth`, `net`, `web3`,
  `txpool` and `debug`. The Go runtime profiling methods of `debug` are off (`enable-profiling = false`).

Find below the JSON-RPC namespaces supported on SteemVM, or head over to the
[JSON-RPC Methods](./methods.md) page for the individual methods and their curl commands.

| Namespace                              | Description                                                                                                                                       | Supported | Enabled in `app.toml` template | Docker node / public endpoint |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------ | ----------------------------- |
| [`eth`](./methods.md#eth-methods)       | Blocks, transactions, state, gas, logs and filters. cosmos/evm adds `eth_getTransactionLogs` to the standard set.                                  | Yes         | Yes                              | Yes                             |
| [`web3`](./methods.md#web3-methods)     | Utility functions for the web3 client.                                                                                                            | Yes         | Yes                              | Yes                             |
| [`net`](./methods.md#net-methods)       | Network information of the node.                                                                                                                  | Yes         | Yes                              | Yes                             |
| [`txpool`](./methods.md#txpool-methods) | Inspect the pending and queued transactions of the node's EVM mempool.                                                                            | Yes         | No                              | Yes                             |
| [`debug`](./methods.md#debug-methods)   | Transaction and block tracing, raw blocks and (with `enable-profiling = true`) Go runtime profiling.                                              | Yes         | No                              | Yes                             |
| `personal`                             | Manages keys held by the node. Never enable it on a node others can reach.                                                                        | Yes         | No                              | No                             |
| `miner`                                | Present in cosmos/evm for compatibility; SteemVM has no mining.                                                                                   | Yes         | No                              | No                             |
| `admin`, `clique`, `les`               | go-ethereum node administration, clique consensus and light-client APIs.                                                                         | No         |                                |                               |

To enable namespaces on your own node, pass them on the command line, for example:

```bash
steemvmd start --json-rpc.enable --json-rpc.api "eth,net,web3,txpool,debug"
```

## Subscribing to Ethereum Events

### Filters

SteemVM also supports the Ethereum [JSON-RPC](./methods.md) filter calls to
subscribe to [state logs](./methods.md#eth_newfilter),
[blocks](./methods.md#eth_newblockfilter) or [pending transactions](./methods.md#eth_newpendingtransactionfilter)
changes.

Under the hood, it uses the CometBFT RPC client's event system to process subscriptions that are
then formatted to Ethereum-compatible events. Filters live in the memory of the node that created them, so poll
the same endpoint you created them on.

```bash
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_newBlockFilter","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

{"jsonrpc":"2.0","id":1,"result":"0xb7a95e7ff52fa148988e95ef329b2d4a"}
```

Then you can check if the state changes with the [`eth_getFilterChanges`](./methods.md#eth_getfilterchanges)
call:

```bash
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getFilterChanges","params":["0xb7a95e7ff52fa148988e95ef329b2d4a"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

{"jsonrpc":"2.0","id":1,"result":["0xe8eceaff0bddf7b83cca3281b7e067e51a24b1551e9bc629e4adbcd04460fc5e"]}
```

### Ethereum Websocket

The Ethereum WebSocket allows you to subscribe to Ethereum logs and events emitted in smart contracts. This way you
don't need to continuously make requests when you want specific information.

Since SteemVM is built with the Cosmos SDK and uses CometBFT as its consensus engine, it inherits the
[event format](../tendermint-rpc.md#rpcwebsocket) from them. To support the WebSocket subscriptions of
[Ethereum's PubSub API](https://geth.ethereum.org/docs/interacting-with-geth/rpc/pubsub), cosmos/evm casts the
CometBFT events it receives into the Ethereum types.

The public mainnet WebSocket endpoint is `wss://evm-ws.steemvmscan.com`. It serves the same namespaces as the
HTTPS endpoint, plus subscriptions. On your own node, the listen address is set with
`--json-rpc.ws-address` (or `ws-address` in `app.toml`, default `"0.0.0.0:8546"`):

```bash
steemvmd start --json-rpc.enable --json-rpc.address="0.0.0.0:8545" --json-rpc.ws-address="0.0.0.0:8546" --json-rpc.api="eth,net,web3,txpool,debug"
```

The template only accepts WebSocket connections whose `Origin` is `127.0.0.1` or `localhost`
(`ws-origins = ["127.0.0.1", "localhost"]`); add your dApp's origin there, or use `--json-rpc.ws-origins`, if a
browser app connects to your node.

Then, start a websocket subscription with [`ws`](https://github.com/hashrocket/ws)

```bash
# connect to the public EVM websocket (or ws://localhost:8546/ on your own node)
ws wss://evm-ws.steemvmscan.com

# subscribe to new Ethereum-formatted block headers
> {"jsonrpc": "2.0", "id": 1, "method": "eth_subscribe", "params": ["newHeads"]}
< {"jsonrpc":"2.0","result":"0xa64101deae31d4d9d19877ce1ada8e8a","id":1}
< {"jsonrpc":"2.0","method":"eth_subscription","params":{"subscription":"0xa64101deae31d4d9d19877ce1ada8e8a","result":{"parentHash":"0xf1147a92ca9ff9eeca03ff1d45ef3b94c551c6dce38ff05925d103ecd9dfe655",...}}}
```

The supported subscriptions are `newHeads`, `logs` and `newPendingTransactions`. A `syncing` subscription is
refused with `syncing subscription is not implemented`.

## Further Considerations

### Gas and fees

`eth_gasPrice` on SteemVM returns the base fee plus a suggested tip (1.125 gwei on mainnet). The base fee never drops
below the 1 gwei floor (`1000000000` asteem); since blocks have no gas limit, it stays at that floor. All values are in
`asteem`, the 18-decimal base unit of STEEM, which plays the role of wei: `1 STEEM = 10^18 asteem`. A transaction is
charged for at least half of its gas limit, and from the v0.0.9 upgrade no transaction may have a gas limit above
16,777,216. See [Gas and fees](/develop/smart-contracts/gas-and-fees) and
[Differences from Ethereum](/develop/differences-from-ethereum).

### Block tags and finality

CometBFT blocks are final once committed. On SteemVM `"latest"`, `"safe"` and `"finalized"` all return the latest
committed block, and `"pending"` also resolves to it.

### HEX value encoding

At present there are two key datatypes that are passed over JSON:

* **quantities** and
* **unformatted byte arrays**.

Both are passed with a hex encoding, however with different requirements to formatting.

When encoding quantities (integers, numbers), encode as hex, prefix with `"0x"`, the most compact representation (slight
exception: zero should be represented as `"0x0"`). Examples:

- `0x41` (65 in decimal)
- `0x400` (1024 in decimal)
- WRONG: `0x` (should always have at least one digit - zero is `"0x0"`)
- WRONG: `0x0400` (no leading zeroes allowed)
- WRONG: `ff` (must be prefixed `0x`)

When encoding unformatted data (byte arrays, account addresses, hashes, bytecode arrays), encode as hex, prefix with
`"0x"`, two hex digits per byte. Examples:

- `0x41` (size 1, `"A"`)
- `0x004200` (size 3, `"\0B\0"`)
- `0x` (size 0, `""`)
- WRONG: `0xf0f0f` (must be even number of digits)
- WRONG: `004200` (must be prefixed `0x`)

### Default block parameter

The following methods have an extra default block parameter:

- [`eth_getBalance`](./methods.md#eth_getbalance)
- [`eth_getCode`](./methods.md#eth_getcode)
- [`eth_getTransactionCount`](./methods.md#eth_gettransactioncount)
- [`eth_getStorageAt`](./methods.md#eth_getstorageat)
- [`eth_call`](./methods.md#eth_call)

When requests are made that act on the state of SteemVM, the last default block parameter determines the height of the
block. A pruned node can only answer for heights it still keeps (see
[Snapshots & Archive Nodes](../snapshots-archives.mdx)).

The following options are possible for the `defaultBlock` parameter:

- `HEX String` - an integer block number
- `String "earliest"` for the earliest/genesis block
- `String "latest"` - for the latest committed block (`"safe"` and `"finalized"` return the same block)
- `String "pending"` - for the pending state/transactions
