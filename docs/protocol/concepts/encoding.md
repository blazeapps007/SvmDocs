---
sidebar_position: 3
---

# Encoding

Encoding is the process of converting data into a byte format that can be stored, hashed, signed and sent over
the network. Every node must encode the same data to exactly the same bytes, or signatures and state hashes would
not match. SteemVM uses two families of encodings: the Cosmos SDK's (Protocol Buffers, and the legacy Amino JSON for
some signatures) and Ethereum's (RLP and typed transaction envelopes).

## Prerequisite Readings

- [Cosmos SDK Encoding](https://docs.cosmos.network/sdk/v0.53/learn/advanced/encoding)
- [Ethereum RLP](https://ethereum.org/en/developers/docs/data-structures-and-encoding/rlp/)

## Encoding Formats

### Protocol Buffers

[Protocol Buffers](https://protobuf.dev/) (protobuf) is the main encoding format of the Cosmos SDK, for both client
and state serialization. Transactions, messages, genesis state and query services of every module, including
SteemVM's own (`steemvm.steembridge.v1`, `steemvm.oracle.data.v1`, `steemvm.oracle.v1`), are defined as protobuf
messages. The definitions are in the
[`proto/`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/proto) folder of the repository.

A Cosmos transaction is a protobuf `TxRaw` made of the serialized `TxBody`, the serialized `AuthInfo`
(signer info and fee) and the signatures. With `SIGN_MODE_DIRECT`, the signer signs the protobuf bytes of a
`SignDoc` (body bytes, auth info bytes, chain ID and account number). Because protobuf encoding is not guaranteed to
be byte-identical across two marshal calls, a signer must put the exact bytes it signed into `TxRaw`.
SteemVM's oracle clients implement this by hand in Go, Python and JavaScript; the exact rules are in
[`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md).

### Amino

The Cosmos SDK also supports the legacy Amino JSON encoding for signing (`SIGN_MODE_LEGACY_AMINO_JSON`).
On SteemVM you meet it mainly in [multisig](./multisig.md) transactions: the CLI's `tx multi-sign` uses Amino JSON
sign mode. SteemVM registers the `eth_secp256k1` key types with the SDK's global Amino codec, which is what makes
transaction simulation (`--gas auto`) and multisig work with Ethereum-style keys.

### RLP

Recursive Length Prefix ([RLP](https://ethereum.org/en/developers/docs/data-structures-and-encoding/rlp/))
is Ethereum's serialization format for nested arrays of bytes. It encodes structure only; integers are big-endian
with no leading zeroes. Ethereum transactions are RLP-encoded, and typed transactions
([EIP-2718](https://eips.ethereum.org/EIPS/eip-2718)) are a type byte followed by an RLP payload.
Ethereum signs the Keccak-256 hash of that encoding.

SteemVM keeps Ethereum transactions in their native encoding so that wallets, block explorers and the JSON-RPC API see
exactly the bytes that were signed. When you call `eth_sendRawTransaction`, the node decodes the signed transaction
and wraps it in a Cosmos SDK message, `MsgEthereumTx`:

```protobuf
message MsgEthereumTx {
  // the Ethereum signer's address, checked against the signature
  bytes from = 5;
  // the raw Ethereum transaction (binary, as signed)
  bytes raw = 6;
}
```

The message travels in a Cosmos transaction marked with the `ExtensionOptionsEthereumTx` extension option, which is
how the ante handler knows to apply Ethereum rules (see [Transactions](./transactions.md)).
The transaction hash that Ethereum tools show is the Keccak-256 hash of the raw Ethereum transaction, as on Ethereum.

The CLI exposes the same path: `steemvmd tx evm raw <TX_HEX>` wraps a raw signed Ethereum transaction into a Cosmos
transaction and broadcasts it.
