---
sidebar_position: 2
---

# Methods

Find below the JSON-RPC methods served by SteemVM, sorted by namespaces. The server is
[cosmos/evm](https://github.com/cosmos/evm)'s (v0.7.5 in SteemVM v0.0.9), and the method set follows SteemVM's
from-source reference,
[`docs/EVM_JSONRPC_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/EVM_JSONRPC_REFERENCE.md).
Only the namespaces a SteemVM node can turn on are listed: `web3`, `net` and `eth` (on by default), and `txpool`
and `debug` (on in the Docker node and on the public endpoint). See
[Ethereum JSON-RPC](./index.md#json-rpc-over-http) for which namespaces are enabled where.

## Curl Examples Explained

The examples below are real calls against the public mainnet endpoint `https://evm.steemvmscan.com` (EVM chain ID
`81630`, `0x13ede`), recorded in December 2026, while mainnet still ran v0.0.8 (cosmos/evm v0.7.3; v0.0.9 is
pending its governance upgrade). To use your own node instead, replace the URL with
`http://localhost:8545`. The WebSocket-only methods need a WebSocket connection: the public
`wss://evm-ws.steemvmscan.com`, or `ws://localhost:8546` on your own node.

Always send the `-H "Content-Type: application/json"` header: curl's `--data` option otherwise sets the content type
to `application/x-www-form-urlencoded`, which the server rejects.

Amounts are in `asteem`, the 18-decimal base unit of STEEM (`1 STEEM = 10^18 asteem`), which plays the role of wei.

## Endpoints

"Public" means the method answers on the public endpoints (`https://evm.steemvmscan.com`, and
`wss://evm-ws.steemvmscan.com` for the WebSocket methods).

| Method                                                                            | Namespace | Implemented | Public | Notes                                     |
|-----------------------------------------------------------------------------------|-----------|-------------|--------|-------------------------------------------|
| [`web3_clientVersion`](#web3_clientversion)                                       | Web3      | Yes           | Yes      |                                           |
| [`web3_sha3`](#web3_sha3)                                                         | Web3      | Yes           | Yes      |                                           |
| [`net_version`](#net_version)                                                     | Net       | Yes           | Yes      |                                           |
| [`net_peerCount`](#net_peercount)                                                 | Net       | Yes           | Yes      |                                           |
| [`net_listening`](#net_listening)                                                 | Net       | Yes           | Yes      |                                           |
| [`eth_protocolVersion`](#eth_protocolversion)                                     | Eth       | Yes           | Yes      |                                           |
| [`eth_syncing`](#eth_syncing)                                                     | Eth       | Yes           | Yes      |                                           |
| [`eth_chainId`](#eth_chainid)                                                     | Eth       | Yes           | Yes      |                                           |
| [`eth_gasPrice`](#eth_gasprice)                                                   | Eth       | Yes           | Yes      |                                           |
| [`eth_maxPriorityFeePerGas`](#eth_maxpriorityfeepergas)                           | Eth       | Yes           | Yes      |                                           |
| [`eth_feeHistory`](#eth_feehistory)                                               | Eth       | Yes           | Yes      |                                           |
| [`eth_accounts`](#eth_accounts)                                                   | Eth       | Yes           |        | Node-held keys only                       |
| [`eth_blockNumber`](#eth_blocknumber)                                             | Eth       | Yes           | Yes      |                                           |
| [`eth_getBalance`](#eth_getbalance)                                               | Eth       | Yes           | Yes      |                                           |
| [`eth_getStorageAt`](#eth_getstorageat)                                           | Eth       | Yes           | Yes      |                                           |
| [`eth_getTransactionCount`](#eth_gettransactioncount)                             | Eth       | Yes           | Yes      |                                           |
| [`eth_getBlockTransactionCountByNumber`](#eth_getblocktransactioncountbynumber)   | Eth       | Yes           | Yes      |                                           |
| [`eth_getBlockTransactionCountByHash`](#eth_getblocktransactioncountbyhash)       | Eth       | Yes           | Yes      |                                           |
| [`eth_getCode`](#eth_getcode)                                                     | Eth       | Yes           | Yes      |                                           |
| [`eth_getProof`](#eth_getproof)                                                   | Eth       | Yes           | Yes      | IAVL proofs, not Merkle-Patricia          |
| [`eth_sign`](#eth_sign)                                                           | Eth       | Yes           |        | Node-held keys only                       |
| [`eth_signTypedData`](#eth_signtypeddata)                                         | Eth       | Yes           |        | Node-held keys only                       |
| [`eth_sendTransaction`](#eth_sendtransaction)                                     | Eth       | Yes           |        | Node-held keys only                       |
| [`eth_fillTransaction`](#eth_filltransaction)                                     | Eth       | Yes           |        |                                           |
| [`eth_resend`](#eth_resend)                                                       | Eth       | Yes           |        | Node-held keys only                       |
| [`eth_sendRawTransaction`](#eth_sendrawtransaction)                               | Eth       | Yes           | Yes      |                                           |
| [`eth_call`](#eth_call)                                                           | Eth       | Yes           | Yes      |                                           |
| [`eth_estimateGas`](#eth_estimategas)                                             | Eth       | Yes           | Yes      |                                           |
| [`eth_createAccessList`](#eth_createaccesslist)                                   | Eth       | Yes           | Yes      |                                           |
| [`eth_getBlockByNumber`](#eth_getblockbynumber)                                   | Eth       | Yes           | Yes      |                                           |
| [`eth_getBlockByHash`](#eth_getblockbyhash)                                       | Eth       | Yes           | Yes      |                                           |
| [`eth_getHeaderByNumber`](#eth_getheaderbynumber)                                 | Eth       | Yes           | Yes      |                                           |
| [`eth_getHeaderByHash`](#eth_getheaderbyhash)                                     | Eth       | Yes           | Yes      |                                           |
| [`eth_getBlockReceipts`](#eth_getblockreceipts)                                   | Eth       | Yes           | Yes      |                                           |
| [`eth_getTransactionByHash`](#eth_gettransactionbyhash)                           | Eth       | Yes           | Yes      |                                           |
| [`eth_getTransactionByBlockHashAndIndex`](#eth_gettransactionbyblockhashandindex) | Eth       | Yes           | Yes      |                                           |
| [`eth_getTransactionByBlockNumberAndIndex`](#eth_gettransactionbyblocknumberandindex) | Eth   | Yes           | Yes      |                                           |
| [`eth_getTransactionReceipt`](#eth_gettransactionreceipt)                         | Eth       | Yes           | Yes      |                                           |
| [`eth_getTransactionLogs`](#eth_gettransactionlogs)                               | Eth       | Yes           | Yes      | cosmos/evm extension                      |
| [`eth_newFilter`](#eth_newfilter)                                                 | Eth       | Yes           | Yes      |                                           |
| [`eth_newBlockFilter`](#eth_newblockfilter)                                       | Eth       | Yes           | Yes      |                                           |
| [`eth_newPendingTransactionFilter`](#eth_newpendingtransactionfilter)             | Eth       | Yes           | Yes      |                                           |
| [`eth_uninstallFilter`](#eth_uninstallfilter)                                     | Eth       | Yes           | Yes      |                                           |
| [`eth_getFilterChanges`](#eth_getfilterchanges)                                   | Eth       | Yes           | Yes      |                                           |
| [`eth_getFilterLogs`](#eth_getfilterlogs)                                         | Eth       | Yes           | Yes      |                                           |
| [`eth_getLogs`](#eth_getlogs)                                                     | Eth       | Yes           | Yes      |                                           |
| [`eth_getUncleCountByBlockHash`](#uncle-methods)                                  | Eth       | N/A         | Yes      | Always `0x0`                              |
| [`eth_getUncleCountByBlockNumber`](#uncle-methods)                                | Eth       | N/A         | Yes      | Always `0x0`                              |
| [`eth_getUncleByBlockHashAndIndex`](#uncle-methods)                               | Eth       | N/A         | Yes      | Always `null`                             |
| [`eth_getUncleByBlockNumberAndIndex`](#uncle-methods)                             | Eth       | N/A         | Yes      | Always `null`                             |
| [`eth_subscribe`](#eth_subscribe)                                                 | Websocket | Yes           | Yes      | WebSocket only                            |
| [`eth_unsubscribe`](#eth_unsubscribe)                                             | Websocket | Yes           | Yes      | WebSocket only                            |
| [`debug_traceTransaction`](#debug_tracetransaction)                               | Debug     | Yes           | Yes      |                                           |
| [`debug_traceBlockByNumber`](#debug_traceblockbynumber)                           | Debug     | Yes           | Yes      |                                           |
| [`debug_traceBlockByHash`](#debug_traceblockbyhash)                               | Debug     | Yes           | Yes      |                                           |
| [`debug_traceBlock`](#debug_traceblock)                                           | Debug     | Yes           | Yes      |                                           |
| [`debug_traceCall`](#debug_tracecall)                                             | Debug     | Yes           | Yes      |                                           |
| [`debug_getRawBlock`](#debug_getrawblock)                                         | Debug     | Yes           | Yes      |                                           |
| [`debug_intermediateRoots`](#debug-profiling-and-runtime-methods)                 | Debug     | Yes           |        | Needs `enable-profiling`                  |
| [`debug_getHeaderRlp`](#debug-profiling-and-runtime-methods)                      | Debug     | Yes           |        | Needs `enable-profiling`                  |
| [`debug_getBlockRlp`](#debug-profiling-and-runtime-methods)                       | Debug     | Yes           |        | Needs `enable-profiling`                  |
| [`debug_printBlock`](#debug-profiling-and-runtime-methods)                        | Debug     | Yes           |        | Needs `enable-profiling`                  |
| `debug_blockProfile`, `debug_cpuProfile`, `debug_startCPUProfile`, `debug_stopCPUProfile` | Debug | Yes     |        | Needs `enable-profiling`                  |
| `debug_mutexProfile`, `debug_setMutexProfileFraction`, `debug_setBlockProfileRate` | Debug    | Yes           |        | Needs `enable-profiling`                  |
| `debug_writeBlockProfile`, `debug_writeMemProfile`, `debug_writeMutexProfile`     | Debug     | Yes           |        | Needs `enable-profiling`                  |
| `debug_gcStats`, `debug_memStats`, `debug_freeOSMemory`, `debug_setGCPercent`     | Debug     | Yes           |        | Needs `enable-profiling`                  |
| `debug_stacks`, `debug_goTrace`, `debug_startGoTrace`, `debug_stopGoTrace`        | Debug     | Yes           |        | Needs `enable-profiling`                  |
| [`txpool_content`](#txpool_content)                                               | TxPool    | Yes           | Yes      |                                           |
| [`txpool_contentFrom`](#txpool_contentfrom)                                       | TxPool    | Yes           | Yes      |                                           |
| [`txpool_inspect`](#txpool_inspect)                                               | TxPool    | Yes           | Yes      |                                           |
| [`txpool_status`](#txpool_status)                                                 | TxPool    | Yes           | Yes      |                                           |

Not available on SteemVM: the proof-of-work and mining methods (`eth_getWork`, `eth_submitWork`,
`eth_submitHashrate`, `eth_mining`, `eth_hashrate`, `eth_coinbase`), the compiler methods (`eth_getCompilers`,
`eth_compileSolidity`, `eth_compileLLL`, `eth_compileSerpent`), `eth_signTransaction`,
`eth_sendPrivateTransaction`, `eth_cancelPrivateTransaction`, `eth_blobBaseFee`, `eth_simulateV1`, and the
`db_*`, `shh_*`, `admin_*`, `clique_*` and `les_*` namespaces. Calling them returns
`the method ... does not exist/is not available`. The `personal` and `miner` namespaces exist in cosmos/evm but are
not enabled on any SteemVM node configuration and are not documented here.

:::tip
Block Number can be entered as a Hex string, `"earliest"`, `"latest"`, `"pending"`, `"safe"` or `"finalized"`.
CometBFT blocks are final when committed, so the last four all return the latest block.
:::

Below is a list of the RPC methods, the parameters and an example response from the namespaces.

## Web3 Methods

### `web3_clientVersion`

Get the web3 client version. On SteemVM it reports the cosmos/evm server build and the Go version.

#### Parameters (0)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"web3_clientVersion","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"Version dev ()\nCompiled at  using Go go1.26.9 (amd64)"}
```

Use `steemvmd version` or the Cosmos REST route `/cosmos/base/tendermint/v1beta1/node_info` to read the SteemVM
release a node runs.

### `web3_sha3`

Returns Keccak-256 (not the standardized SHA3-256) of its parameter.

:::caution
Unlike go-ethereum, cosmos/evm hashes the parameter **as a text string**, without hex-decoding it
(`crypto.Keccak256(hexutil.Bytes(input))` on the raw string in `rpc/namespaces/ethereum/web3/api.go`). Passing
`"0x68656c6c6f20776f726c64"` returns the hash of those 24 characters, not of the bytes `hello world`. To hash bytes,
hash locally (`ethers.keccak256`, viem's `keccak256`, `cast keccak`).
:::

#### Parameters (1)

- input `string` (required), hashed as UTF-8 text

```json
// Request: hashes the 11 characters "hello world"
curl -X POST --data '{"jsonrpc":"2.0","method":"web3_sha3","params":["hello world"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result: keccak256("hello world")
{"jsonrpc":"2.0","id":1,"result":"0x47173285a8d7341e5e972fc677286384f802f8ef42a5ec5f03bbfa254cb01fad"}

// Request: a hex string is NOT decoded; this hashes the 24 characters "0x68656c6c6f20776f726c64"
curl -X POST --data '{"jsonrpc":"2.0","method":"web3_sha3","params":["0x68656c6c6f20776f726c64"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x5b2c76da96136d193336fad3fbc049867b8ca157da22f69ae0e4923648250acc"}
```

## Net Methods

### `net_version`

Returns the current network id. On SteemVM it is the EVM chain ID as a decimal string.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"net_version","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"81630"}
```

### `net_peerCount`

Returns the number of CometBFT peers currently connected to the node.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"net_peerCount","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":9}
```

### `net_listening`

Returns if client is actively listening for network connections.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"net_listening","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":true}
```

## Eth Methods

### `eth_protocolVersion`

Returns the current Ethereum protocol version (a static value).

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_protocolVersion","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x41"}
```

### `eth_syncing`

Returns `false` when the node is synced, otherwise a sync-status object derived from CometBFT's sync state.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_syncing","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":false}
```

### `eth_chainId`

Returns the EVM chain ID: `0x13ede` (81630).

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x13ede"}
```

### `eth_gasPrice`

Returns the suggested gas price in `asteem`: the current base fee plus a suggested tip. The base fee has a floor of
1 gwei (`0x3b9aca00`); the result below is 1.125 gwei.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_gasPrice","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x430e2340"}
```

### `eth_maxPriorityFeePerGas`

Returns the suggested EIP-1559 priority fee (tip) in `asteem`. cosmos/evm computes it as
`baseFee × (elasticity_multiplier − 1) / base_fee_change_denominator`, which is 0.125 gwei with SteemVM's
parameters (1 gwei × 1 / 8).

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_maxPriorityFeePerGas","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x7735940"}
```

### `eth_feeHistory`

Returns historical base fees, gas-used ratios and priority-fee percentiles (EIP-1559). The number of blocks is capped
by `feehistory-cap` in `app.toml` (100 in the template).

#### Parameters

- Number of blocks
- Newest block (number or tag)
- Reward percentiles

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_feeHistory","params":["0x2","latest",[25,75]],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"oldestBlock":"0x65cff","reward":[["0x0","0x0"],["0x0","0x0"]],"baseFeePerGas":["0x3b9aca00","0x3b9aca00","0x3b9aca00"],"gasUsedRatio":[0,0],"baseFeePerBlobGas":["0x1","0x1","0x1"],"blobGasUsedRatio":[0,0]}}
```

### `eth_accounts`

Returns the addresses the node holds keys for. A public node holds none, and with `allow-insecure-unlock = false`
(the template default) the call is refused over HTTP.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_accounts","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"error":{"code":-32000,"message":"account unlock with HTTP access is forbidden"}}
```

### `eth_blockNumber`

Returns the current block height.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x65cff"}
```

### `eth_getBalance`

Returns the STEEM balance of an address, in `asteem`, at a given block. This is the same bank balance a Cosmos query
shows for the account's `steem1…` address. The result below is about 12.198 STEEM.

#### Parameters

- Account Address
- Block Number or Block Hash ([EIP-1898](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1898.md))

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getBalance","params":["0xde3c86e588cc0760b91f33a14d712e494f150795","0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0xa92bac018efc8af9"}
```

:::note
`eth_getBalance` only returns STEEM (`asteem`). Bridged SBD (`asbd`) is read through its ERC-20 at
`0x0000000000000000000000000000000000000901` (`balanceOf`) with [`eth_call`](#eth_call).
:::

### `eth_getStorageAt`

Returns the value from a storage position at a given address.

#### Parameters

- Account Address
- Integer of the position in the storage
- Block Number or Block Hash ([EIP-1898](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1898.md))

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getStorageAt","params":["0x6103286f7e807a9e582edb35c503d0ee7851de58","0x0","latest"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x0000000000000000000000000000000000000000000000000000000000000000"}
```

### `eth_getTransactionCount`

Returns the number of transactions sent from an address (its nonce) at a given block.

#### Parameters

- Account Address
- Block Number or Block Hash ([EIP-1898](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1898.md))

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getTransactionCount","params":["0xde3c86e588cc0760b91f33a14d712e494f150795","0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x348"}
```

### `eth_getBlockTransactionCountByNumber`

Returns the number of Ethereum transactions in a block, by block number.

#### Parameters

- Block number

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getBlockTransactionCountByNumber","params":["0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x2"}
```

### `eth_getBlockTransactionCountByHash`

Returns the number of Ethereum transactions in a block, by block hash.

#### Parameters

- Block Hash

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getBlockTransactionCountByHash","params":["0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x2"}
```

### `eth_getCode`

Returns the code at a given address and block. The SBD ERC-20 at `0x…0901` returns its ERC-20 bytecode; the static
precompiles (such as steembridge at `0x…0900`) return `0x`.

#### Parameters

- Account Address
- Block Number or Block Hash ([EIP-1898](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1898.md))

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getCode","params":["0x0000000000000000000000000000000000000900","latest"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x"}
```

### `eth_getProof`

Returns the account and storage values of an address together with a proof. On SteemVM the proofs are proofs of the
Cosmos SDK (IAVL) store, not Ethereum Merkle-Patricia proofs, so Ethereum proof verifiers cannot check them. Pass an
explicit block number: on the public endpoint `"latest"` currently returns `cannot query with height < 0`.

#### Parameters

- Address of account or contract
- Array of storage keys
- Block Number or Block Hash ([EIP-1898](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1898.md))

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getProof","params":["0xde3c86e588cc0760b91f33a14d712e494f150795",[],"0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result (accountProof shortened)
{"jsonrpc":"2.0","id":1,"result":{"address":"0xde3c86e588cc0760b91f33a14d712e494f150795","accountProof":["0x0ac7040a1501de3c86e588cc...","0x0aff010a036163631220bc39a45f..."],"balance":"0xa92bac018efc8af9","codeHash":"0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470","nonce":"0x348","storageHash":"0x0000000000000000000000000000000000000000000000000000000000000000","storageProof":[]}}
```

### `eth_sign`

The `sign` method calculates an Ethereum specific signature with:
`sign(keccak256("\x19Ethereum Signed Message:\n" + len(message) + message)))`.

By adding a prefix to the message makes the calculated signature recognizable as an Ethereum specific signature.
This prevents misuse where a malicious dApp can sign arbitrary data (e.g. transaction) and use the signature to
impersonate the victim.

:::warning
The key must be held by the node (in its keyring). The public endpoint and normal nodes hold no account keys, so
this returns an error there. Sign in the wallet instead (MetaMask `personal_sign`, ethers.js `signMessage`).
:::

#### Parameters

- Account Address
- Message to sign

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_sign","params":["0xde3c86e588cc0760b91f33a14d712e494f150795","0xdeadbeaf"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"error":{"code":-32000,"message":"no key for given address or file; key with address steem1mc7gdevgesrkpwglxws56ufwf9832pu4pw3r72 not found: key not found"}}
```

The error shows the same 20-byte address in its `steem1…` form: SteemVM accounts are one key with two encodings.

### `eth_signTypedData`

Signs [EIP-712](https://eips.ethereum.org/EIPS/eip-712) typed data with a key held by the node. Like
[`eth_sign`](#eth_sign), it only works on a node that holds the key; dApps should use the wallet's
`eth_signTypedData_v4`.

#### Parameters

- Account Address
- Typed data object

### `eth_sendTransaction`

Signs a transaction with a key held by the node and broadcasts it. Normal wallet flows sign locally and use
[`eth_sendRawTransaction`](#eth_sendrawtransaction) instead; this method fails on nodes without keys, including the
public endpoint.

#### Parameters

- Object containing:

    `from`: `DATA`, 20 Bytes - The address the transaction is sent from.

    `to`: `DATA`, 20 Bytes - (optional when creating new contract) The address the transaction is directed to.

    `gas`: `QUANTITY` - (optional) Integer of the gas provided for the transaction execution.
    It will return unused gas.

    `gasPrice`: `QUANTITY` - (optional) Integer of the gas price used for each paid gas, in `asteem`.
    Use `maxFeePerGas` / `maxPriorityFeePerGas` for an EIP-1559 transaction.

    `value`: `QUANTITY` - (optional) Value sent with this transaction, in `asteem`.

    `data`: `DATA` - The compiled code of a contract OR the hash of the invoked method signature and encoded parameters.
    For details see Ethereum Contract ABI.

    `nonce`: `QUANTITY` - (optional) Integer of a nonce.
    This allows to overwrite your own pending transactions that use the same nonce.

#### Result

The transaction hash.

### `eth_fillTransaction`

Fills in the defaults (nonce, gas, fees) of an unsigned transaction and returns it RLP-encoded for external signing.

#### Parameters

- Transaction object (same fields as [`eth_sendTransaction`](#eth_sendtransaction))

#### Result

An object with `raw` (the RLP-encoded unsigned transaction) and `tx` (the filled transaction).

### `eth_resend`

Replaces a pending transaction sent by a node-held key with new gas price and gas limit values.

#### Parameters

- The original transaction object
- New gas price
- New gas limit

#### Result

The hash of the replacement transaction.

### `eth_sendRawTransaction`

Submits a signed transaction (contract call, contract creation or value transfer) to the mempool. This is how
wallets and libraries send transactions. The transaction must be signed for chain ID `81630`, and its gas price
(or `maxFeePerGas`) must be at least the 1 gwei floor.

#### Parameters

- The signed transaction data (RLP-encoded, hex)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_sendRawTransaction","params":["0x02f8..."],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"<transaction hash>"}
```

### `eth_call`

Executes a new message call immediately without creating a transaction on the block chain. This is how you read
contract and precompile `view` functions.

#### Parameters

- Object containing:

    `from`: `DATA`, 20 Bytes - (optional) The address the transaction is sent from.

    `to`: `DATA`, 20 Bytes - The address the transaction is directed to.

    `gas`: `QUANTITY` - (optional) Gas provided for the call execution. `eth_call` consumes zero gas, but this
    parameter may be needed by some executions. Capped by `gas-cap` in `app.toml` (25,000,000 in the template).

    `gasPrice`: `QUANTITY` - (optional) Gas price used for each paid gas.

    `value`: `QUANTITY` - (optional) Value sent with this transaction.

    `data`: `DATA` - (optional) Hash of the method signature and encoded parameters.
    For details see Ethereum Contract ABI in the Solidity documentation.

- Block number or Block Hash ([EIP-1898](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1898.md))

The example reads the on-chain STEEM/USD price from the oracledata precompile at `0x…0902`
(`getPrice("STEEM/USD_External")`):

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_call","params":[{"to":"0x0000000000000000000000000000000000000902","data":"0x524f388900000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000012535445454d2f5553445f45787465726e616c0000000000000000000000000000"},"latest"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x000000000000000000000000000000000000000000000000007dcf35763f9cad00000000000000000000000000000000000000000000000000000000000002b7000000000000000000000000000000000000000000000000000000006b154d4c"}
```

The three words are `rate` (`0x7dcf35763f9cad` = 0.035412… with 18 decimals), `updateEpoch` (695) and `updateTime`
(a Unix timestamp).

### `eth_estimateGas`

Returns an estimate of the gas required to send the transaction. A plain STEEM transfer costs `0x5208` (21000).
The node caps the estimate at its `gas-cap` (25,000,000 in the shipped `app.toml`) and, from the v0.0.9 upgrade, at
the Osaka per-transaction limit of 16,777,216. Send with a limit close to the estimate: SteemVM charges at least half
the gas limit (`min_gas_multiplier` 0.5).

#### Parameters

- Object containing:

    `from`: `DATA`, 20 Bytes - The address the transaction is sent from.

    `to`: `DATA`, 20 Bytes - (optional when creating new contract) The address the transaction is directed to.

    `value`: `QUANTITY` - (optional) Value sent with this transaction.

    `data`: `DATA` - (optional) Call data.

- Block number or Block Hash (optional)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_estimateGas","params":[{"from":"0xde3c86e588cc0760b91f33a14d712e494f150795","to":"0x0000000000000000000000000000000000000000","value":"0x1"}],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x5208"}
```

### `eth_createAccessList`

Returns an [EIP-2930](https://eips.ethereum.org/EIPS/eip-2930) access list for a transaction, and the gas it would
use with that list.

#### Parameters

- Transaction object (same fields as [`eth_call`](#eth_call))
- Block number or Block Hash

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_createAccessList","params":[{"from":"0xde3c86e588cc0760b91f33a14d712e494f150795","to":"0x6103286f7e807a9e582edb35c503d0ee7851de58","data":"0x70a08231000000000000000000000000de3c86e588cc0760b91f33a14d712e494f150795","gas":"0x30d40"},"latest"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"accessList":[],"gasUsed":"0x186a0"}}
```

### `eth_getBlockByNumber`

Returns information about a block by block number.

#### Parameters

- Block Number
- If true it returns the full transaction objects, if false only the hashes of the transactions.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getBlockByNumber","params":["0x6529d",false],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result (logsBloom shortened)
{"jsonrpc":"2.0","id":1,"result":{"baseFeePerGas":"0x3b9aca00","blobGasUsed":"0x0","difficulty":"0x0","excessBlobGas":"0x0","extraData":"0x","gasLimit":"0xffffffff","gasUsed":"0x7d6ca","hash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","logsBloom":"0x0000...0400","miner":"0x23a7578327ac7331ec1c5f1e15d14f04304276ad","mixHash":"0x0000000000000000000000000000000000000000000000000000000000000000","nonce":"0x0000000000000000","number":"0x6529d","parentBeaconBlockRoot":"0x0000000000000000000000000000000000000000000000000000000000000000","parentHash":"0x72b19725c381833d4dcf2643e3c6ef43a68a03d19ce7925adf61b285e2e30b23","receiptsRoot":"0x355b46992e0ae3cd007cd00fcddbcbc189bf07c9cc39187502adb43afa28a657","requestsHash":"0xe3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855","sha3Uncles":"0x1dcc4de8dec75d7aab85b567b6ccd41ad312451b948a7413f0a142fd40d49347","size":"0x463","stateRoot":"0x5d1b6d0148ed191694d5d8d4c3d4fc0d93993511b0a28f05405457fa082cbff5","timestamp":"0x6b150a22","transactions":["0x8269aad0f41d252c243691d40abcfb1a3db499215c11e7bec252f3239f0c0578","0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990"],"transactionsRoot":"0xbad72c47ca75857b7137296c68b726c27bc23db0b32d07cdb17009970ab48e8a","uncles":[],"withdrawals":[],"withdrawalsRoot":"0x56e81f171bcc55a6ff8345e692c0f86e5b48e01b996cadc001622fb5e363b421"}}
```

`gasLimit` is `0xffffffff` because the block gas limit is unlimited (`max_gas = -1`); `miner` is the block proposer's
address; `difficulty` is always `0x0`.

### `eth_getBlockByHash`

Returns information about a block by block hash.

#### Parameters

- Hash of a block.
- If true it returns the full transaction objects, if false only the hashes of the transactions.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getBlockByHash","params":["0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72",false],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
// same object as eth_getBlockByNumber above
```

### `eth_getHeaderByNumber`

Returns a block header (no transactions) by block number.

#### Parameters

- Block Number

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getHeaderByNumber","params":["0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result (shortened)
{"jsonrpc":"2.0","id":1,"result":{"baseFeePerGas":"0x3b9aca00","blobGasUsed":"0x0","difficulty":"0x0","excessBlobGas":"0x0","extraData":"0x","gasLimit":"0xffffffff","gasUsed":"0x7d6ca","hash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72",...}}
```

### `eth_getHeaderByHash`

Returns a block header (no transactions) by block hash.

#### Parameters

- Hash of a block

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getHeaderByHash","params":["0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com
```

### `eth_getBlockReceipts`

Returns the receipts of every Ethereum transaction in a block.

#### Parameters

- Block Number or Block Hash

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getBlockReceipts","params":["0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result (shortened)
{"jsonrpc":"2.0","id":1,"result":[{"blockHash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","blockNumber":"0x6529d","contractAddress":null,"cumulativeGasUsed":"0x721c8","effectiveGasPrice":"0x9502f900","from":"0x33c4db64dcfe72540cac4ae241d175fa4bd1ebfd","gasUsed":"0x721c8","logs":[...],...},{...}]}
```

### `eth_getTransactionByHash`

Returns a transaction by its Ethereum hash.

#### Parameters

- Hash of a transaction

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getTransactionByHash","params":["0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"blockHash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","blockNumber":"0x6529d","from":"0xde3c86e588cc0760b91f33a14d712e494f150795","gas":"0xd935","gasPrice":"0x430e2340","maxFeePerGas":"0x430e2340","maxPriorityFeePerGas":"0x430e2340","hash":"0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990","input":"0x095ea7b300000000000000000000000061cdf7673e3931020e64f1b1b518c51106a6d3ae00000000000000000000000000000000000000000000017cb7ec49d32b5e20ff","nonce":"0x347","to":"0x6103286f7e807a9e582edb35c503d0ee7851de58","transactionIndex":"0x1","value":"0x0","type":"0x2","accessList":[],"chainId":"0x13ede","v":"0x1","r":"0xb1c01426816143e890d46d174b6d76331e8d00a6e80277b9d4364882cc940ba3","s":"0x50e8e8f2d824bd38c4a805a833a2280bf5cee09fe5408e555e540bd41c50b41f","yParity":"0x1"}}
```

### `eth_getTransactionByBlockHashAndIndex`

Returns a transaction by block hash and transaction index.

#### Parameters

- Hash of a block.
- Transaction index position.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getTransactionByBlockHashAndIndex","params":["0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","0x1"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
// same object as eth_getTransactionByHash above
```

### `eth_getTransactionByBlockNumberAndIndex`

Returns a transaction by block number and transaction index.

#### Parameters

- Block Number
- Transaction index position.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getTransactionByBlockNumberAndIndex","params":["0x6529d","0x1"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
// same object as eth_getTransactionByHash above
```

### `eth_getTransactionReceipt`

Returns the receipt of a transaction by transaction hash.

Note: the CometBFT tx result code and the Ethereum receipt status are switched:

|         | CometBFT | Ethereum |
|---------|----------|----------|
| Success | 0        | 1        |
| Fail    | non-zero | 0        |

#### Parameters

- Hash of a transaction

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getTransactionReceipt","params":["0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result (logsBloom shortened)
{"jsonrpc":"2.0","id":1,"result":{"blockHash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","blockNumber":"0x6529d","contractAddress":null,"cumulativeGasUsed":"0xb502","effectiveGasPrice":"0x430e2340","from":"0xde3c86e588cc0760b91f33a14d712e494f150795","gasUsed":"0xb502","logs":[{"address":"0x6103286f7e807a9e582edb35c503d0ee7851de58","topics":["0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925","0x000000000000000000000000de3c86e588cc0760b91f33a14d712e494f150795","0x00000000000000000000000061cdf7673e3931020e64f1b1b518c51106a6d3ae"],"data":"0x00000000000000000000000000000000000000000000017cb7ec49d32b5e20ff","blockNumber":"0x6529d","transactionHash":"0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990","transactionIndex":"0x1","blockHash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","blockTimestamp":"0x6b150a22","logIndex":"0x3","removed":false}],"logsBloom":"0x0000...0400","status":"0x1","to":"0x6103286f7e807a9e582edb35c503d0ee7851de58","transactionHash":"0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990","transactionIndex":"0x1","type":"0x2"}}
```

### `eth_getTransactionLogs`

A cosmos/evm extension, not part of the standard Ethereum JSON-RPC: returns the logs of one transaction without
fetching the full receipt.

#### Parameters

- Hash of a transaction

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getTransactionLogs","params":["0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":[{"address":"0x6103286f7e807a9e582edb35c503d0ee7851de58","topics":["0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925","0x000000000000000000000000de3c86e588cc0760b91f33a14d712e494f150795","0x00000000000000000000000061cdf7673e3931020e64f1b1b518c51106a6d3ae"],"data":"0x00000000000000000000000000000000000000000000017cb7ec49d32b5e20ff","blockNumber":"0x6529d","transactionHash":"0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990","transactionIndex":"0x1","blockHash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","blockTimestamp":"0x6b150a22","logIndex":"0x3","removed":false}]}
```

### `eth_newFilter`

Creates a log filter (by address, topics and block range) and returns its id. Poll it with
[`eth_getFilterChanges`](#eth_getfilterchanges). A node keeps at most `filter-cap` filters (200 in the `app.toml`
template), and filters it stops being polled for are removed after a timeout.

#### Parameters

- Filter object (same fields as [`eth_getLogs`](#eth_getlogs))

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_newFilter","params":[{"fromBlock":"latest","topics":[]}],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0xf9cb06316cb7a03d56eda2f0b4657cc3"}
```

### `eth_newBlockFilter`

Creates a filter in the node, to notify when a new block arrives.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_newBlockFilter","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0xb7a95e7ff52fa148988e95ef329b2d4a"}
```

### `eth_newPendingTransactionFilter`

Creates a filter in the node, to notify when new pending transactions arrive.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_newPendingTransactionFilter","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x79bd2e9e7dd34ae71c7c7b4a06e4bd3b"}
```

### `eth_uninstallFilter`

Removes the filter with the given filter id. Returns true if the filter was successfully uninstalled, otherwise false.

#### Parameters

- The filter id

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_uninstallFilter","params":["0xb7a95e7ff52fa148988e95ef329b2d4a"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":true}
```

### `eth_getFilterChanges`

Polling method for a filter. It returns what happened since the last poll: block hashes for a block filter,
transaction hashes for a pending-transaction filter, or logs for a log filter.

#### Parameters

- The filter id

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getFilterChanges","params":["0xb7a95e7ff52fa148988e95ef329b2d4a"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":["0xe8eceaff0bddf7b83cca3281b7e067e51a24b1551e9bc629e4adbcd04460fc5e"]}
```

### `eth_getFilterLogs`

Returns all logs matching the criteria of a log filter (created with [`eth_newFilter`](#eth_newfilter)).

#### Parameters

- The filter id

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getFilterLogs","params":["0xf9cb06316cb7a03d56eda2f0b4657cc3"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":[]}
```

### `eth_getLogs`

Returns an array of all logs matching a given filter object. A query may span at most `block-range-cap` blocks and
return at most `logs-cap` logs (10000 each in the `app.toml` template).

#### Parameters

- Object containing:

    `fromBlock`: `QUANTITY|TAG` - (optional, default: `"latest"`) Integer block number, or a block tag.

    `toBlock`: `QUANTITY|TAG` - (optional, default: `"latest"`) Integer block number, or a block tag.

    `address`: `DATA|Array`, 20 Bytes - (optional) Contract address or a list of addresses from which logs should
    originate.

    `topics`: Array of `DATA`, - (optional) Array of 32 Bytes `DATA` topics. Topics are order-dependent. Each topic
    can also be an array of `DATA` with "or" options.

    `blockHash`: `DATA`, 32 Bytes - (optional, [EIP-234](https://eips.ethereum.org/EIPS/eip-234)) Restricts the logs
    returned to the single block with this hash. If `blockHash` is present in the filter criteria, then neither
    `fromBlock` nor `toBlock` are allowed.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getLogs","params":[{"fromBlock":"0x6529d","toBlock":"0x6529d","address":"0x6103286f7e807a9e582edb35c503d0ee7851de58"}],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":[{"address":"0x6103286f7e807a9e582edb35c503d0ee7851de58","topics":["0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925","0x000000000000000000000000de3c86e588cc0760b91f33a14d712e494f150795","0x00000000000000000000000061cdf7673e3931020e64f1b1b518c51106a6d3ae"],"data":"0x00000000000000000000000000000000000000000000017cb7ec49d32b5e20ff","blockNumber":"0x6529d","transactionHash":"0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990","transactionIndex":"0x1","blockHash":"0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72","blockTimestamp":"0x6b150a22","logIndex":"0x3","removed":false}]}
```

### Uncle methods

CometBFT has no uncle blocks. `eth_getUncleCountByBlockHash` and `eth_getUncleCountByBlockNumber` always return
`0x0`; `eth_getUncleByBlockHashAndIndex` and `eth_getUncleByBlockNumberAndIndex` always return `null`.

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"eth_getUncleCountByBlockNumber","params":["0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":"0x0"}
```

## WebSocket Methods

These methods need a WebSocket connection: the public `wss://evm-ws.steemvmscan.com`, or `ws://localhost:8546` on
your own node. Read about the underlying event system in [CometBFT RPC](../tendermint-rpc.md#rpcwebsocket).

### `eth_subscribe`

Subscribe using JSON-RPC notifications. This allows clients to wait for events instead of polling for them.

It works by subscribing to particular events. The node will return a subscription id. For each event that matches
the subscription a notification with relevant data is sent together with the subscription id.

#### Parameters

- Subscription name: `newHeads`, `logs` or `newPendingTransactions` (`syncing` is refused with
  `syncing subscription is not implemented`)
- For `logs`, an optional filter object with `address` and `topics`

```json
// Request (on wss://evm-ws.steemvmscan.com): logs of the SBD ERC-20
{"jsonrpc":"2.0","id":1,"method":"eth_subscribe","params":["logs",{"address":"0x0000000000000000000000000000000000000901"}]}

// Result
{"jsonrpc":"2.0","result":"0x6947ab8b8b4b1b8187e53022b2391be1","id":1}
```

Each matching event then arrives as an `eth_subscription` notification, for example for `newHeads`:

```json
{"jsonrpc":"2.0","method":"eth_subscription","params":{"subscription":"0xa64101deae31d4d9d19877ce1ada8e8a","result":{"parentHash":"0xf1147a92ca9ff9eeca03ff1d45ef3b94c551c6dce38ff05925d103ecd9dfe655","sha3Uncles":"0x1dcc4de8dec75d7aab85b567b6ccd41ad312451b948a7413f0a142fd40d49347","miner":"0x98444475cfea8070fca65e516f603ac755243614",...}}}
```

### `eth_unsubscribe`

Unsubscribe from an event using the subscription id.

#### Parameters

- Subscription ID

```json
// Request
{"jsonrpc":"2.0","id":5,"method":"eth_unsubscribe","params":["0x6947ab8b8b4b1b8187e53022b2391be1"]}

// Result
{"jsonrpc":"2.0","result":true,"id":5}
```

## Debug Methods

The `debug` namespace is on in the Docker node and on the public endpoint, and off in the `app.toml` template.
Tracing re-executes transactions, so it is much heavier than a normal query; prefer your own node for bulk tracing.

The built-in tracers (such as `callTracer` and `prestateTracer`) can always be used. Tracers written in JavaScript
and passed in the request are refused from SteemVM v0.0.9 (cosmos/evm v0.7.5) unless the node sets
`enable-custom-js-tracers = true` under `[json-rpc]` in `app.toml`. Keep it `false` on any node that serves the
public.

### `debug_traceTransaction`

The `traceTransaction` debugging method will attempt to run the transaction in the exact same manner as it was executed
on the network. It will replay any transaction that may have been executed prior to this one before it will finally
attempt to execute the transaction that corresponds to the given hash.

#### Parameters

- Hash of a transaction
- Trace Config (optional), for example `{"tracer":"callTracer"}`

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"debug_traceTransaction","params":["0x44db594fbf2887de22dfea27f853a03b6b32a372d24ab4c3567e2174036ae990",{"tracer":"callTracer"}],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"from":"0xde3c86e588cc0760b91f33a14d712e494f150795","gas":"0xd935","gasUsed":"0xb502","input":"0x095ea7b300000000000000000000000061cdf7673e3931020e64f1b1b518c51106a6d3ae00000000000000000000000000000000000000000000017cb7ec49d32b5e20ff","output":"0x0000000000000000000000000000000000000000000000000000000000000001","to":"0x6103286f7e807a9e582edb35c503d0ee7851de58","type":"CALL","value":"0x0"}}
```

### `debug_traceBlockByNumber`

The `traceBlockByNumber` endpoint accepts a block number and will replay the block that is already present in the
database. It returns one trace per transaction.

#### Parameters

- Block Number
- Trace Config (optional)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"debug_traceBlockByNumber","params":["0x6529d",{"tracer":"callTracer","tracerConfig":{"onlyTopCall":true}}],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result (input of the first call shortened)
{"jsonrpc":"2.0","id":1,"result":[{"result":{"from":"0x33c4db64dcfe72540cac4ae241d175fa4bd1ebfd","gas":"0x721c8","gasUsed":"0x721c8","input":"0x4cba916c...","output":"0x000000000000000000000000000000000000000000000000000000000000004f0000000000000000000000000000000000000000000000000000000000000050","to":"0xbf265f50a0dc055bc9a62f9bdd75422314159b0d","type":"CALL","value":"0x0"}},{"result":{"from":"0xde3c86e588cc0760b91f33a14d712e494f150795","gas":"0xd935","gasUsed":"0xb502","input":"0x095ea7b300000000000000000000000061cdf7673e3931020e64f1b1b518c51106a6d3ae00000000000000000000000000000000000000000000017cb7ec49d32b5e20ff","output":"0x0000000000000000000000000000000000000000000000000000000000000001","to":"0x6103286f7e807a9e582edb35c503d0ee7851de58","type":"CALL","value":"0x0"}}]}
```

### `debug_traceBlockByHash`

Same as [`debug_traceBlockByNumber`](#debug_traceblockbynumber), but takes a block hash.

#### Parameters

- Hash of a block
- Trace Config (optional)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"debug_traceBlockByHash","params":["0x22d89d587a6b0efdf4f89c444f97d1aea927c7efaef60c68069016cf0099fc72",{"tracer":"callTracer","tracerConfig":{"onlyTopCall":true}}],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
// same array as debug_traceBlockByNumber above
```

### `debug_traceBlock`

Traces every transaction in a block that you pass in RLP-encoded form (for example the output of
[`debug_getRawBlock`](#debug_getrawblock)).

#### Parameters

- RLP-encoded block (hex)
- Trace Config (optional)

### `debug_traceCall`

Traces a call as [`eth_call`](#eth_call) would execute it, without creating a transaction.

#### Parameters

- Transaction object (same fields as [`eth_call`](#eth_call))
- Block Number or Block Hash
- Trace Config (optional)

The example traces `symbol()` on the SBD ERC-20 at `0x…0901` (the output decodes to `"SBD"`):

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"debug_traceCall","params":[{"to":"0x0000000000000000000000000000000000000901","data":"0x95d89b41"},"latest",{"tracer":"callTracer"}],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"from":"0x0000000000000000000000000000000000000000","gas":"0x17d7840","gasUsed":"0xbebc20","input":"0x95d89b41","output":"0x000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000000035342440000000000000000000000000000000000000000000000000000000000","to":"0x0000000000000000000000000000000000000901","type":"CALL","value":"0x0"}}
```

### `debug_getRawBlock`

Returns the RLP-encoded block.

#### Parameters

- Block Number or Block Hash

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"debug_getRawBlock","params":["0x6529d"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result (shortened)
{"jsonrpc":"2.0","id":1,"result":"0xf90460f90265a072b19725c381833d4dcf2643e3c6ef43a68a03d19ce7925adf61b285e2e30b23..."}
```

### Debug profiling and runtime methods

The remaining `debug` methods inspect or profile the node process itself: `debug_intermediateRoots`,
`debug_getHeaderRlp`, `debug_getBlockRlp`, `debug_printBlock`, the CPU, block and mutex profilers
(`debug_cpuProfile`, `debug_startCPUProfile`, `debug_stopCPUProfile`, `debug_blockProfile`, `debug_mutexProfile`,
`debug_setBlockProfileRate`, `debug_setMutexProfileFraction`, `debug_writeBlockProfile`, `debug_writeMemProfile`,
`debug_writeMutexProfile`), the Go runtime methods (`debug_gcStats`, `debug_memStats`, `debug_freeOSMemory`,
`debug_setGCPercent`, `debug_stacks`) and the Go execution tracer (`debug_goTrace`, `debug_startGoTrace`,
`debug_stopGoTrace`).

They only work when the node sets `enable-profiling = true` under `[json-rpc]` in `app.toml` (default `false`). The
public endpoint keeps it off:

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"debug_getHeaderRlp","params":[414365],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"error":{"code":-32000,"message":"profiling disabled in the debug namespace"}}
```

Several of them write files on the node or change its runtime settings. Only turn profiling on for a node that is
not reachable by others.

## TxPool Methods

The `txpool` namespace reads the node's EVM mempool (cosmos/evm's own mempool, configured under `[evm.mempool]` in
`app.toml`). It is on in the Docker node and on the public endpoint, and off in the `app.toml` template. Transactions
usually leave the pool within one block (~6 s), so the results are often empty.

### `txpool_content`

Returns a list of the exact details of all the transactions currently pending for inclusion in the next block(s),
as well as the ones that are being scheduled for future execution only.

#### Parameters (0)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"txpool_content","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"pending":{},"queued":{}}}
```

### `txpool_contentFrom`

Same as [`txpool_content`](#txpool_content), restricted to the transactions of one sender.

#### Parameters (1)

- Account Address

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"txpool_contentFrom","params":["0xde3c86e588cc0760b91f33a14d712e494f150795"],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"pending":{},"queued":{}}}
```

### `txpool_inspect`

Returns a list on text format to summarize all the transactions currently pending for inclusion in the next block(s),
as well as the ones that are being scheduled for future execution only. This is a method specifically tailored to
developers to quickly see the transactions in the pool and find any potential issues.

#### Parameters (0)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"txpool_inspect","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"pending":{},"queued":{}}}
```

### `txpool_status`

Returns the number of transactions currently pending for inclusion in the next block(s), as well as the ones that are
being scheduled for future execution only.

#### Parameters (0)

```json
// Request
curl -X POST --data '{"jsonrpc":"2.0","method":"txpool_status","params":[],"id":1}' -H "Content-Type: application/json" https://evm.steemvmscan.com

// Result
{"jsonrpc":"2.0","id":1,"result":{"pending":"0x0","queued":"0x0"}}
```
