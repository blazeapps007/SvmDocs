---
sidebar_position: 4
---

# CometBFT RPC

The CometBFT RPC (formerly Tendermint RPC) allows you to query transactions, blocks, consensus state, broadcast
transactions, etc. SteemVM runs CometBFT v0.39.4. The public mainnet endpoint is `https://rpc.steemvmscan.com`; a
node of your own serves it on port `26657` (`[rpc] laddr` in `config.toml`).

The CometBFT RPC reference can be found in the [CometBFT docs](https://docs.cometbft.com/). CometBFT
supports the following RPC protocols:

- URI over HTTP
- JSON-RPC over HTTP
- JSON-RPC over WebSockets

Opening the endpoint root (`https://rpc.steemvmscan.com/`) in a browser lists every available route.

## URI/HTTP

A GET request with arguments encoded as query parameters:

```bash
curl "https://rpc.steemvmscan.com/block?height=5"
```

Other useful routes:

```bash
# node info, latest height, catching_up
curl https://rpc.steemvmscan.com/status

# active validator set (ed25519 consensus keys)
curl https://rpc.steemvmscan.com/validators

# block events (BeginBlock/EndBlock and every tx result) at a height
curl "https://rpc.steemvmscan.com/block_results?height=10"
```

## RPC/HTTP

JSON-RPC requests can be POST'd to the root RPC endpoint via HTTP:

```bash
curl -X POST -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","id":1,"method":"status","params":{}}' \
  https://rpc.steemvmscan.com
```

See the [clients table](./index.mdx#clients) for the other APIs a node serves.

## RPC/Websocket

### Cosmos and CometBFT Events

`Event`s are objects that contain information about the execution of the application
and are triggered after a block is committed. They are mainly used by service providers
like block explorers and wallets to track the execution of various messages and index transactions.
You can get the full list of `event` categories and values [here](#list-of-cometbft-events).

More on Events:

- [Cosmos SDK Events](https://docs.cosmos.network/sdk/v0.53/learn/advanced/events)

### Subscribing to Events via Websocket

CometBFT provides a WebSocket connection at `/websocket` to subscribe or unsubscribe to CometBFT `Events`.
The public endpoint is `wss://rpc.steemvmscan.com/websocket`. On your own node it is served on the RPC listen
address, set with `laddr` under `[rpc]` in `config.toml` or the `--rpc.laddr` flag when starting the node
(the Docker image starts the node with `--rpc.laddr tcp://0.0.0.0:26657`):

```bash
steemvmd start --rpc.laddr="tcp://127.0.0.1:26657"
```

Then, start a websocket subscription with [ws](https://github.com/hashrocket/ws)

```bash
# connect to the CometBFT websocket of your node
ws ws://localhost:26657/websocket

# subscribe to new block headers
> { "jsonrpc": "2.0", "method": "subscribe", "params": ["tm.event='NewBlockHeader'"], "id": 1 }
```

The `type` and `attribute` value of the `query` allow you to filter the specific `event` you are
looking for. For example, an Ethereum transaction on SteemVM (`MsgEthereumTx`) emits an `event` of type
`ethereum_tx` with attributes such as `ethereumTxHash`, `txHash`, `recipient`, `amount` and `txGasUsed`.
Subscribing to every Ethereum transaction sent to one contract would be done like so:

```json
{
    "jsonrpc": "2.0",
    "method": "subscribe",
    "id": "0",
    "params": {
        "query": "tm.event='Tx' AND ethereum_tx.recipient='0x6103286f7e807a9E582EDB35c503D0ee7851DE58'"
    }
}
```

The `recipient` value is the checksummed (mixed-case) hex address, exactly as the event emits it.

SteemVM's own modules emit events too. For example, the bridge emits `deposit_minted` (attributes `deposit_id`,
`destination`, `amount`, `asset`) when validators finalize a deposit from Steem. To watch deposits credited to one
account (`destination` is the `steem1…` address):

```json
{
    "jsonrpc": "2.0",
    "method": "subscribe",
    "id": "0",
    "params": {
        "query": "tm.event='Tx' AND deposit_minted.destination='steem1…'"
    }
}
```

The generic syntax looks like this:

```json
{
    "jsonrpc": "2.0",
    "method": "subscribe",
    "id": "0",
    "params": {
        "query": "tm.event='<event_value>' AND eventType.eventAttribute='<attribute_value>'"
    }
}
```

### List of CometBFT Events

The main events you can subscribe to are:

- `NewBlock`: Contains the block and the `events` triggered while it was finalized.
- `NewBlockHeader`: Contains the new block header.
- `NewBlockEvents`: Contains only the block-level `events` (no transactions).
- `Tx`: Contains the `events` triggered during transaction processing.
- `ValidatorSetUpdates`: Contains validator set updates for the block.

:::tip
The events of each module are described in the [Modules](/protocol/modules) section. For the bridge,
the event types are defined in
[`x/oracle/bridge/types/events.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/x/oracle/bridge/types/events.go)
(`deposit_*`, `withdrawal_*`, `name_*`), and the price feed emits `aggregate_prevote`, `aggregate_vote` and
`exchange_rate_update`.
:::

List of the CometBFT event keys:

|                                                      | Event Type       |
| ---------------------------------------------------- | ---------------- |
| Subscribe to a specific event                        | `"tm.event"`     |
| Subscribe to a specific transaction                  | `"tx.hash"`      |
| Subscribe to transactions at a specific block height | `"tx.height"`    |
| Block events at a specific height                    | `"block.height"` |

Below are the block-level values that you can use for the `tm.event` key. CometBFT also publishes internal
consensus events (`NewRound`, `Vote`, `Polka`, `TimeoutPropose`, ...); see the CometBFT docs for the full list.

|                        | Event Value             |
| ---------------------- | ----------------------- |
| New block              | `"NewBlock"`            |
| New block header       | `"NewBlockHeader"`      |
| New block events       | `"NewBlockEvents"`      |
| New Byzantine Evidence | `"NewEvidence"`         |
| New transaction        | `"Tx"`                  |
| Validator set updated  | `"ValidatorSetUpdates"` |

### Example

```bash
ws wss://rpc.steemvmscan.com/websocket
> { "jsonrpc": "2.0", "method": "subscribe", "params": ["tm.event='NewBlockHeader'"], "id": 1 }
```

Example response (the first message, `{"jsonrpc":"2.0","id":1,"result":{}}`, confirms the subscription):

```json
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "query": "tm.event='NewBlockHeader'",
        "data": {
            "type": "tendermint/event/NewBlockHeader",
            "value": {
                "header": {
                    "version": { "block": "11" },
                    "chain_id": "SteemVM-Manaslu-81630",
                    "height": "417076",
                    "time": "2026-12-06T12:04:16.435509125Z",
                    "last_block_id": {
                        "hash": "D309D4A27626D9DF1E2FE86A4FC59197A4F16B3F5EA87DC37D3F3FAF7A251883",
                        "parts": {
                            "total": 1,
                            "hash": "AA54319A1AA7DB77F1B6B6ECF1AFFE607B7E2E4D5E18A2AD2E0473C1B5816E1F"
                        }
                    },
                    "last_commit_hash": "540D87FB5575418B09EF11D3E7E5FACDC9DA86E57C01B8D2571E1FE745C6DDA2",
                    "data_hash": "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855",
                    "validators_hash": "F43BAE9B7B36A09234858A8996CEA25A2B8FB8F4E8D7A6246F9F3BBCBD658C9F",
                    "next_validators_hash": "F43BAE9B7B36A09234858A8996CEA25A2B8FB8F4E8D7A6246F9F3BBCBD658C9F",
                    "consensus_hash": "048091BC7DDC283F77BFBF91D73C44DA58C3DF8A9CBC867405D8B7F3DAADA22F",
                    "app_hash": "C155274A64D6646CDBE9E0D20A42183BF636F34ACF5459D03209F4EC9D996813",
                    "last_results_hash": "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855",
                    "evidence_hash": "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855",
                    "proposer_address": "48E6278EF48F358DACEB6D62E0050BF40A76BE83"
                }
            }
        },
        "events": { "tm.event": ["NewBlockHeader"] }
    }
}
```

:::tip
**Note:** An Ethereum transaction has two hashes: the Ethereum hash (`0x…`, what wallets and the EVM explorer
show) and the CometBFT hash of the Cosmos transaction that carries it. To find an Ethereum transaction through the
CometBFT RPC, search by the `ethereum_tx.ethereumTxHash` event attribute:

```bash
curl "https://rpc.steemvmscan.com/tx_search?query=%22ethereum_tx.ethereumTxHash='0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990'%22&prove=false&page=1&per_page=30&order_by=%22asc%22"
```

The result's `hash` (`1163153A…`) is the CometBFT transaction hash at height `414365`.
:::
