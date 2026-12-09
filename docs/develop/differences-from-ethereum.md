---
sidebar_position: 3
---

import ProjectValue from '@site/src/components/ProjectValue';

# Differences from Ethereum

SteemVM runs go-ethereum's EVM through [cosmos/evm](https://github.com/cosmos/evm) inside a Cosmos SDK chain with
CometBFT consensus. Solidity code, ABIs, wallets and tooling work as on Ethereum. This page lists what behaves
differently, so nothing surprises you in production. It describes mainnet on release v0.0.8 (cosmos/evm v0.7.3) and,
where noted, from the v0.0.9 upgrade (cosmos/evm v0.7.5).

## At a glance

| Topic | Ethereum | SteemVM |
| --- | --- | --- |
| Chain IDs | one | EVM chain ID <ProjectValue keyword="chain_id" /> (<ProjectValue keyword="chain_id_hex" />) and Cosmos chain ID <ProjectValue keyword="cosmos_chain_id" /> |
| Native coin | ETH | STEEM, base unit `asteem` (18 decimals, = wei) |
| Supply | issuance and burn | only what was bridged in from Steem; no inflation, no faucet |
| Block time | 12 s | about 6.5 s (CometBFT, `timeout_commit` 6 s) |
| Finality | about two epochs | immediate: a committed block is final, no reorgs |
| Base fee | moves with demand | stays at the 1 gwei floor (blocks have no gas limit) |
| Gas charged | gas used | `max(gasUsed, gasLimit × 0.5)` |
| Fees go to | burn + proposer tip | 50% stakers, 25% community pool, 25% burned |
| Transaction types | 0, 1, 2, 3, 4 | 0, 1, 2 and 4 (EIP-7702); no blob transactions |
| Replay protection | EIP-155 recommended | EIP-155 required on nodes with the shipped config |
| Extra precompiles | none | staking, distribution, gov, bank, IBC, Steem bridge, price feed, ... |

## Accounts and addresses

- Keys are `eth_secp256k1`, derived on BIP44 coin type 60 (`m/44'/60'/0'/0/0`), so a MetaMask mnemonic gives the
  same account in MetaMask, Keplr and `steemvmd`.
- Each account has two spellings of the same 20 bytes: `0x…` for the EVM and `steem1…` (bech32) for Cosmos tools.
  Validators also have a `steemvaloper1…` operator address. Convert with the bech32 precompile at
  `0x0000000000000000000000000000000000000400` or `steemvmd debug addr`.
- Coins can arrive at an address without any EVM transaction: bridge deposits, Cosmos `bank send`, staking rewards and
  bridge refunds are bank credits. They change `address.balance` but run no contract code and emit no EVM log. Don't
  assume a contract's balance only changes through `receive()` or `payable` functions.
- Module accounts (for example `steemblackhole`, `fee_collector`) can't receive coins: a transfer to one fails in the
  block with no EVM receipt. To burn STEEM, send it to `0x000000000000000000000000000000000000dEaD`: from v0.0.9
  the chain burns that address's balance at the end of every block
  ([Fees and burn](/protocol/fees-and-burn#burning-steem-yourself)).

## Blocks and finality

- **Finality.** CometBFT commits a block once validators with more than 2/3 of the voting power sign it, and a
  committed block is never reverted. Indexers need no confirmation depth or reorg handling. The block tags `latest`,
  `safe`, `finalized` and `pending` all return the latest committed block.
- **Block time** is about 6.5 seconds. Don't hard-code 12 s in time-based logic; use `block.timestamp`.
- **Block fields.** `difficulty` is `0`, there are no uncles (`eth_getUncle*` return `0x0` or `null`), and
  `gasLimit` reports `0xffffffff` because consensus sets no block gas limit. The block hash is the CometBFT header
  hash.
- **`block.coinbase`** is the block proposer's validator operator address, as a 20-byte address.
- **`block.prevrandao` is a constant** (`0xff…ff`), not randomness. Never use it, or `block.difficulty`, as a source
  of randomness.
- **`BLOCKHASH`** returns the CometBFT hash of recent blocks; the chain keeps `history_serve_window` (8192) block
  hashes.

## Gas and fees

See [Gas and fees](./smart-contracts/gas-and-fees.md) for details.

- Gas is paid in STEEM. The minimum gas price is 1 gwei and the base fee stays at that floor. `eth_gasPrice` suggests
  1.125 gwei (base fee plus a 0.125 gwei tip).
- A transaction is charged for at least half its gas limit (`min_gas_multiplier` 0.5). Use `eth_estimateGas` instead
  of generous fixed limits.
- From the v0.0.9 upgrade the Osaka rules apply: nodes refuse a transaction with a gas limit above 16,777,216
  (2^24, EIP-7825) at the mempool, as upstream cosmos/evm does
  (see [Gas and fees](/develop/smart-contracts/gas-and-fees)), and the `CLZ` opcode and the `P256VERIFY`
  precompile (`0x0100`) are available.
- Fees are not burned the Ethereum way. They are split 50% to stakers, 25% to the community pool and 25% burned at
  the start of the next block.

## Transactions

- Accepted Ethereum transaction types: legacy (0), access list (1), EIP-1559 (2) and EIP-7702 set-code (4). Blob
  transactions (type 3) are not accepted, and `eth_blobBaseFee` is not available.
- Nodes started from the shipped `app.toml` (`allow-unprotected-txs = false`) reject transactions without EIP-155
  replay protection. Set chain ID 81630 in your tooling.
- The EVM mempool is cosmos/evm's own, not go-ethereum's txpool. Each node holds up to 16 executable and 64 queued
  (future-nonce) transactions per account in the shipped config, and a replacement needs a 10% higher price
  (`price-bump`).
- Cosmos transactions (staking, governance, `steemvmd tx steembridge …`) live in the same blocks as EVM
  transactions but do not appear in `eth_getBlockByNumber`. Their effects on balances are visible to the EVM.

## Contracts

- Contract creation and calls are permissionless (`access_control` is `ACCESS_TYPE_PERMISSIONLESS` for both).
- The usual Ethereum precompiles (`0x01`–`0x11`) are present. SteemVM adds stateful precompiles at `0x0400`,
  `0x0800`–`0x0807` and `0x0900`–`0x0902`; see the [list of precompiles](./smart-contracts/list-precompiles.md).
  Calls into them go to Cosmos modules and can move STEEM in and out of accounts.
- The chain has no preinstalled contracts (the EVM `preinstalls` list in genesis is empty): CREATE2 factories,
  Multicall3 and Permit2 are not deployed at their usual addresses unless someone deploys them.
- STEEM is native, like ETH: there is no WSTEEM at a fixed address. Bridged SBD is a native ERC-20 at
  `0x0000000000000000000000000000000000000901` whose balance is the account's `asbd` bank balance.
- Local EVMs (Hardhat Network, `anvil`) don't have SteemVM's precompiles. Test code that calls them on a
  [local SteemVM node](/develop/testnet).

## JSON-RPC

The full method list is on [JSON-RPC methods](./api/ethereum-json-rpc/methods.md). Differences to know:

- `eth_getProof` returns IAVL (Cosmos store) proofs, not Merkle-Patricia proofs.
- `web3_sha3` hashes its parameter as a text string: `web3_sha3("0x68656c6c6f")` returns the Keccak-256 of the
  12 characters `0x68656c6c6f`, not of the bytes `hello`. Hash locally (`ethers.keccak256`, `cast keccak`) instead.
- The `syncing` subscription is not implemented; `newHeads`, `logs` and `newPendingTransactions` are.
- Mining, compiler, `eth_signTransaction`, `eth_simulateV1` and `eth_blobBaseFee` are not available; neither are the
  `admin`, `clique`, `les`, `db` and `shh` namespaces.
- `eth_getLogs` is limited to 10,000 blocks per query and 10,000 logs per response on default node settings.
- Filters created with `eth_newFilter` live in the memory of one node; poll the same endpoint.

## Cosmos side

- Some activity happens only on the Cosmos side: validators attest bridge deposits and vote prices with Cosmos
  transactions, and the bridge mints in consensus. Read it through the Cosmos REST API, gRPC or CometBFT events
  (see [API](./api/index.mdx)).
- EIP-712 signing of Cosmos transactions is not supported, so Ledger devices cannot sign Cosmos transactions through
  Keplr on SteemVM. Ordinary Ethereum transactions are unaffected. See
  [Wallet integration](./wallet-integration/index.mdx#ledger-and-hardware-wallets).
