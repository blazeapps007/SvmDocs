---
sidebar_position: 1
---

# Accounts

Crypto wallets (or accounts) can be created and represented in different ways on different blockchains.
For developers who work with accounts on SteemVM, for example when integrating wallets into a dApp frontend,
it is important to understand that SteemVM accounts are Ethereum accounts:
the same key and the same 20-byte address, shown either as `0x…` or as `steem1…`.

## Prerequisite Readings

- [Cosmos SDK Accounts](https://docs.cosmos.network/sdk/v0.53/learn/beginner/accounts)
- [Ethereum Accounts](https://ethereum.org/en/developers/docs/accounts/)

## Creating Accounts

To create an account you can create a private key, a keystore file (a private key protected by a password),
or a mnemonic phrase (a string of words that can derive many private keys).

Aside from having different security features, the biggest difference between these is
that a private key or keystore file only gives you one account.
A mnemonic phrase gives you control of many accounts, all accessible with that same phrase.

Cosmos chains, like SteemVM, support creating accounts from mnemonic phrases, known as
[hierarchical deterministic key generation](https://github.com/confio/cosmos-hd-key-derivation-spec) (HD keys).
HD keys derive addresses by combining the mnemonic phrase with a
[derivation path](https://learnmeabitcoin.com/technical/derivation-paths).
Blockchains can differ in which derivation path they use,
so to reach the same accounts from a mnemonic you must use that chain's derivation path.

## Representing Accounts

The terms "account" and "address" are often used interchangeably to describe crypto wallets.
In the Cosmos SDK, an account designates a pair of public key (PubKey) and private key (PrivKey).
The derivation path defines what the private key, public key, and address are.

The PubKey can be encoded into addresses in different formats, which identify users and other parties.
A common address form on Cosmos chains is the bech32 format (on SteemVM, `steem1...`).
Addresses are also attached to messages to identify their sender.

The PrivKey is used to create digital signatures that prove that the owner of an address approved a message.
The signature scheme is the Elliptic Curve Digital Signature Algorithm (ECDSA): the chain recovers or verifies the
signer's public key and compares it with the address in the message.

## SteemVM Accounts

SteemVM accounts use Ethereum's keys: the secp256k1 curve, with addresses derived the Ethereum way
(Keccak-256 of the public key, last 20 bytes). On Cosmos SDK chains this key type is called **`eth_secp256k1`**.
It is the default and the only key type of the `steemvmd` keyring.

The HD path is `m/44'/60'/0'/0/0` for the first account: SteemVM uses the
[BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki) coin type `60` of Ethereum, unlike many other
Cosmos chains that use coin type `118` ([list of coin types](https://github.com/satoshilabs/slips/blob/master/slip-0044.md)).

As a result, **one mnemonic gives the same account in MetaMask and in `steemvmd`**. Import your `steemvmd` mnemonic
into MetaMask, or import a MetaMask private key with `steemvmd keys unsafe-import-eth-key`, and you get the same
account and the same balance.

:::warning
Do not create keys with the plain Cosmos `secp256k1` type for SteemVM (for example with a generic Cosmos wallet
set to coin type 118). Those accounts cannot sign EVM transactions, and their mnemonic derives a different
address in MetaMask.
:::

On-chain, an account is a standard Cosmos SDK `BaseAccount` whose public key has the type
`/cosmos.evm.crypto.v1.ethsecp256k1.PubKey`. A contract's code and code hash are stored by the
[EVM module](../modules/evm.md), not in the account itself.

### Addresses and Public Keys

[BIP-0173](https://github.com/satoshilabs/slips/blob/master/slip-0173.md) defines the bech32 format, which has a
human-readable part (HRP) that identifies its usage. SteemVM's base HRP is `steem`.

There are 3 main types of HRP for the `Addresses`/`PubKeys` on SteemVM:

- Addresses and keys for **accounts**, which identify users (e.g. the sender of a `message`). They are derived using
  the **`eth_secp256k1`** curve.
- Addresses and keys for **validator operators**, which identify the operators of validators. They are the operator's
  account key, shown with a different prefix.
- Addresses and keys for **consensus nodes**, which identify the validator nodes participating in consensus. They are
  derived from the node's **`ed25519`** consensus key (`priv_validator_key.json`).

|                    | Address bech32 Prefix | Pubkey bech32 Prefix | Curve           | Address byte length | Pubkey byte length |
|--------------------|-----------------------|----------------------|-----------------|---------------------|--------------------|
| Accounts           | `steem`               | `steempub`           | `eth_secp256k1` | `20`                | `33` (compressed)  |
| Validator Operator | `steemvaloper`        | `steemvaloperpub`    | `eth_secp256k1` | `20`                | `33` (compressed)  |
| Consensus Nodes    | `steemvalcons`        | `steemvalconspub`    | `ed25519`       | `20`                | `32`               |

### Address formats for clients

An account can be shown in both [Bech32](https://en.bitcoin.it/wiki/Bech32) (`steem1...`)
and hex (`0x...`) formats. Both encode the same 20 bytes.

The Bech32 format is the default for Cosmos SDK queries and transactions through the CLI and REST.
The hex format is what Ethereum tools (MetaMask, ethers.js, the JSON-RPC API) use.
Either one works as the destination of a bridge deposit or a name registration.

For example, the `fee_collector` module account:

- **Address (Bech32)**: `steem17xpfvakm2amg962yls6f84z3kell8c5lxvg9x8`
- **Address (Hex)**: `0xF1829676DB577682E944FC3493D451B67FF3E29F`

### Address conversion

`steemvmd debug addr <address>` converts an address between hex and bech32 formats. For example:

```bash title="Bech32"
$ steemvmd debug addr steem17xpfvakm2amg962yls6f84z3kell8c5lxvg9x8
Address: [241 130 150 118 219 87 118 130 233 68 252 52 147 212 81 182 127 243 226 159]
Address (hex): F1829676DB577682E944FC3493D451B67FF3E29F
Bech32 Acc: steem17xpfvakm2amg962yls6f84z3kell8c5lxvg9x8
Bech32 Val: steemvaloper17xpfvakm2amg962yls6f84z3kell8c5lvl8kay
Bech32 Con: steemvalcons17xpfvakm2amg962yls6f84z3kell8c5lcv5239
```

```bash title="Hex"
$ steemvmd debug addr F1829676DB577682E944FC3493D451B67FF3E29F
Address: [241 130 150 118 219 87 118 130 233 68 252 52 147 212 81 182 127 243 226 159]
Address (hex): F1829676DB577682E944FC3493D451B67FF3E29F
Bech32 Acc: steem17xpfvakm2amg962yls6f84z3kell8c5lxvg9x8
Bech32 Val: steemvaloper17xpfvakm2amg962yls6f84z3kell8c5lvl8kay
Bech32 Con: steemvalcons17xpfvakm2amg962yls6f84z3kell8c5lcv5239
```

The EVM module's queries convert too (`steemvmd query evm bech32-to-0x <address>` and
`steemvmd query evm 0x-to-bech32 <address>`), and so does the bech32 precompile at
`0x0000000000000000000000000000000000000400` from Solidity.

### Key output

:::tip
The keyring output (i.e. `steemvmd keys`) shows addresses and public keys in Bech32 format only.
:::

Use `steemvmd keys show` with the flag `--bech <type>` (`acc|val|cons`) to see the different address forms of a key:

```bash title="Accounts"
$ steemvmd keys show dev0 --bech acc
- address: steem1f6kjcv7ealkvjthrztxsn0ymasxynr2fx2uexl
  name: dev0
  pubkey: '{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"A5b1m8zdoS4xCrxm0GFaXYsxgyzCklj8GCeuT8WJrOpV"}'
  type: local
```

```bash title="Validator"
$ steemvmd keys show dev0 --bech val
- address: steemvaloper1f6kjcv7ealkvjthrztxsn0ymasxynr2fven2au
  name: dev0
  pubkey: '{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"A5b1m8zdoS4xCrxm0GFaXYsxgyzCklj8GCeuT8WJrOpV"}'
  type: local
```

`--bech cons` prints the same account key with the `steemvalcons` prefix. That is **not** your node's consensus
address: the consensus key is the node's `ed25519` key. Show it with `steemvmd comet show-validator` and
`steemvmd comet show-address` on the node.

## Querying an Account

You can query an account with the CLI, REST (or gRPC on your own node), or JSON-RPC.

### Command Line Interface

```bash
$ steemvmd query auth account <steem1-address> --node https://rpc.steemvmscan.com:443
account:
  type: /cosmos.auth.v1beta1.BaseAccount
  value:
    account_number: "<number>"
    address: <steem1-address>
    public_key:
      type: /cosmos.evm.crypto.v1.ethsecp256k1.PubKey
      value:
        key: <base64 compressed public key>
    sequence: "<number of transactions sent>"
```

An account only has a `public_key` on-chain after it has sent its first transaction.
For a module account, use `steemvmd query auth module-account <name>`.

### Cosmos REST

```bash
# GET /cosmos/auth/v1beta1/accounts/{address}
curl -s "https://api.steemvmscan.com/cosmos/auth/v1beta1/accounts/<steem1-address>"

# Balance, nonce and code hash of a 0x address, from the EVM module
curl -s "https://api.steemvmscan.com/cosmos/evm/vm/v1/account/<0x-address>"
```

### JSON-RPC

From Ethereum tooling, use the usual JSON-RPC methods such as
[`eth_getBalance`](/develop/api/ethereum-json-rpc/methods) and `eth_getTransactionCount`:

```bash
curl -s -X POST -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"eth_getBalance","params":["<0x-address>","latest"],"id":1}' \
  https://evm.steemvmscan.com
```

Balances are returned in `asteem` (wei-equivalent, 18 decimals).
