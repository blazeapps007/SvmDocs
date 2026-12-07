# Block Explorers

Blockchain explorers allow users to query the blockchain for data.
Explorers are often compared to search engines for the blockchain.
By using an explorer, users can search and track balances, transactions, contracts, and other data broadcast to the
blockchain.

SteemVM has two block explorers: an EVM explorer and a Cosmos explorer.
Each explorer shows data from its own environment: the EVM explorer shows Ethereum-formatted data
(blocks, transactions, accounts, smart contracts, tokens, etc.) and the Cosmos explorer shows Cosmos-formatted data
(Cosmos transactions such as staking, governance and bridge messages, blocks, accounts, module data, etc.).

Because SteemVM accounts use `eth_secp256k1` keys, the same account has a `0x…` address (EVM explorer) and a
`steem1…` address (Cosmos explorer). Both are encodings of the same 20 bytes.

## List of Block Explorers

Below are the public block explorers for SteemVM mainnet, both run by the SteemVM team:

### Mainnet

| Service       | Support  | URL                                                          | Contract Verification |
| ------------- | -------- | ------------------------------------------------------------ | --------------------- |
| SVM EVM Scan  | `evm`    | [evmscan.steemvmscan.com](https://evmscan.steemvmscan.com)   | Permissionless ([how to](/develop/tools/contract-verifications)) |
| SVM Scan      | `cosmos` | [steemvmscan.com](https://steemvmscan.com)                   | Not applicable        |

The EVM explorer is a Blockscout instance. Besides the web UI it serves an Etherscan-compatible API at
`https://evmscan.steemvmscan.com/api`, which is what contract verification plugins and many indexing tools use (see
[Graphs Indexers](/develop/graphs-indexers)).

For network-wide figures such as the STEEM and SBD supply, the `svm.bank` reserves on Steem and bridge activity, see
the project site [SvmApp](https://svmapp.com).

### Testnet

SteemVM has no public testnet, so there is no testnet explorer. See [Testnet](/develop/testnet) for local networks.
