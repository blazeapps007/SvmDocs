---
sidebar_position: 11
---

# Signing

Signing is the process of creating a digital signature with a private key, proving that the owner of an account
approved a transaction. On SteemVM every account key is an `eth_secp256k1` key (see [Accounts](./accounts.md)), and
the same key can sign both kinds of transactions the chain accepts: Ethereum transactions and Cosmos transactions.
The two are signed differently.

## Ethereum transactions

Ethereum transactions are signed exactly as on Ethereum, by MetaMask, ethers.js, viem, Foundry, Hardhat or any other
Ethereum tool: the wallet signs the Keccak-256 hash of the encoded transaction with secp256k1, including the chain ID
81630 ([EIP-155](./replay-protection.md)). No SteemVM-specific code is needed. The node recovers the sender's address
from the signature and checks it against the `from` field of the `MsgEthereumTx` that wraps the transaction.

## Cosmos transactions

Cosmos transactions (bank sends from the CLI, staking, governance votes, bridge-outs with `steemvmd`, validator
attestations…) are signed over a **sign document** that includes the Cosmos chain ID `SteemVM-Manaslu-81630`,
the account number and the sequence. The sign modes you will meet on SteemVM:

| Sign mode | Used by |
| :-- | :-- |
| `SIGN_MODE_DIRECT` | the default of `steemvmd`; SteemVM's oracle clients |
| `SIGN_MODE_LEGACY_AMINO_JSON` | [multisig](./multisig.md) transactions (`tx multi-sign`) |

The `eth_secp256k1` signature differs from the Cosmos SDK's plain `secp256k1` in two ways: the digest is the
**Keccak-256** hash of the sign bytes (not SHA-256), and the signature is go-ethereum style, 65 bytes
`R || S || V` with a low-S value. For `SIGN_MODE_DIRECT`, the sign bytes are the protobuf-encoded `SignDoc`.

SteemVM's three oracle clients (Go, Python and JavaScript) implement this signing by hand, because no general Cosmos
library covers the `eth_secp256k1` key type in every language. The byte-exact rules, with test vectors, are in
[`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md).
In JavaScript, [`@cosmjs/proto-signing`](https://github.com/cosmos/cosmjs) can build and encode the transaction,
with a custom signer for the `eth_secp256k1` signature, as SteemVM's JS oracle client does.

With the CLI, signing is part of every `steemvmd tx` command. For offline signing, build the transaction with
`--generate-only`, sign it with `steemvmd tx sign`, and broadcast it with `steemvmd tx broadcast`
(see the [CLI commands](/protocol/steemvmd-cli/cli-commands)).

:::note
Some Ethermint-based chains let users sign Cosmos transactions in MetaMask through EIP-712 typed data.
SteemVM does **not** support EIP-712 signing of Cosmos transactions in release v0.0.9: it is deferred to a later
release. Sign Cosmos transactions with `steemvmd` or the oracle clients (`SIGN_MODE_DIRECT`).
From MetaMask, use the [precompiles](/develop/smart-contracts/list-precompiles)
instead: they let an ordinary Ethereum transaction stake, vote, bridge out or confirm a name.
:::
