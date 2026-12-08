---
sidebar_position: 6
---

# SteemVM Client Integrations

Client integration libraries play a crucial role in blockchain technology by making it easier for developers to
interact with the blockchain network. Libraries abstract away complexities and provide integrations and methods to
allow developers to create products in a more consistent manner.

SteemVM has two interfaces: the Ethereum JSON-RPC (for EVM transactions, contracts and the precompiles) and the Cosmos
SDK interfaces (CometBFT RPC, REST and gRPC, for Cosmos transactions and module queries). Most dApps only need the
first.

## Ethereum Client Integrations

ethers.js, viem and web3.js are the most commonly used libraries in dApp development. Use them with SteemVM exactly as
with any EVM chain: connect to `https://evm.steemvmscan.com` (chain ID `81630`) or to a wallet such as MetaMask.
They also contain utilities for tasks like handling 18-decimal amounts (STEEM has 18 decimals on SteemVM, like ETH).

- [ethers.js](https://docs.ethers.org/) aims to be a complete and compact library for interacting with the Ethereum
blockchain and its ecosystem.
- [viem](https://viem.sh/) is a TypeScript interface for Ethereum with typed contract calls and wallet clients.
- [web3.js](https://docs.web3js.org/) is a collection of libraries that allow you to interact with a local or remote
Ethereum node using HTTP, IPC or WebSocket.

Everything SteemVM-specific is also reachable through these libraries, because it is exposed as precompiled contracts:
the bridge and name service (`0x…0900`), the price feed (`0x…0902`), the SBD ERC-20 (`0x…0901`) and the Cosmos
modules (staking, distribution, governance, bank, IBC). Load the ABI and call them like any other contract. For
example, with ethers.js:

```js
import { ethers } from "ethers";

const provider = new ethers.JsonRpcProvider("https://evm.steemvmscan.com");
const bridge = new ethers.Contract(
  "0x0000000000000000000000000000000000000900",
  ["function resolveName(string steemAccount) view returns (address addr, uint64 registrationId, uint64 linkedAt)"],
  provider,
);

const [addr] = await bridge.resolveName("alice");
console.log(addr); // the SteemVM address linked to @alice, or the zero address
```

The same lookup with viem:

```ts
import { createPublicClient, defineChain, http, parseAbi } from "viem";

const steemvm = defineChain({
  id: 81630,
  name: "SteemVM",
  nativeCurrency: { name: "STEEM", symbol: "STEEM", decimals: 18 },
  rpcUrls: { default: { http: ["https://evm.steemvmscan.com"] } },
});

const client = createPublicClient({ chain: steemvm, transport: http() });
const [addr] = await client.readContract({
  address: "0x0000000000000000000000000000000000000900",
  abi: parseAbi(["function resolveName(string steemAccount) view returns (address addr, uint64 registrationId, uint64 linkedAt)"]),
  functionName: "resolveName",
  args: ["alice"],
});
```

See the [list of precompiles](/develop/smart-contracts/list-precompiles) for the interfaces. The
[steembridge](/develop/smart-contracts/precompiles/steembridge) and
[oracledata](/develop/smart-contracts/precompiles/oracledata) pages have full ethers.js, viem and Foundry examples.

:::note
SteemVM has no Multicall3 contract at the usual address (the chain has no preinstalled contracts). Libraries that
batch reads through Multicall3 (viem's `multicall`, ethers-multicall and similar) need a deployment of your own.
:::

## Cosmos Client Integrations

There is no official SteemVM client SDK for Cosmos transactions. If you need them (for example to sign a
`MsgBridgeOut` for SBD, or a staking message from a backend), note that SteemVM accounts use the `eth_secp256k1` key
type (coin type 60), not Cosmos' usual `secp256k1`:

- **Keplr** signs Cosmos transactions with these keys, using the chain's registered configuration (see
[Wallet Integration](/develop/wallet-integration)). Ledger accounts are not supported for Cosmos transactions,
because SteemVM does not accept EIP-712-signed Cosmos transactions.
- **CosmJS**: [`@cosmjs/proto-signing`](https://github.com/cosmos/cosmjs) handles transaction building and
broadcasting, but needs a custom signer for `eth_secp256k1` (Keccak-256 digest,
`/cosmos.evm.crypto.v1.ethsecp256k1.PubKey` public keys).
- **Reference code:** SteemVM's own off-chain oracle clients sign Cosmos transactions in
[Go](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/oracle/go),
[Python](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/oracle/python) and
[JavaScript](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/oracle/js) (CosmJS plus a
custom `OfflineDirectSigner`). The exact signing rules are documented in
[`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md).
- **The CLI:** `steemvmd` covers every transaction and query. See the [CLI](/protocol/steemvmd-cli) docs.

### Address conversion

A `0x…` address and a `steem1…` address are two encodings of the same 20 bytes, so conversion is a plain bech32
encode/decode with the `steem` prefix. You can also convert with:

- the `bech32` precompile at `0x0000000000000000000000000000000000000400`, from a contract or any EVM library;
- `steemvmd debug addr <address>`, which prints the hex and bech32 forms.
