# Frequently Asked Questions

## Concepts

<details>

<summary><b>What is the difference between "eth_secp256k1" and "ed25519" on SteemVM?</b></summary>

SteemVM uses two kinds of keys for two different jobs.

**`eth_secp256k1`** is the key type of every account: users, validator operators and contract deployers alike.
It is the same elliptic curve (secp256k1) and the same address derivation (Keccak-256 of the public key, last
20 bytes) as Ethereum, so one key works in MetaMask and in `steemvmd`. The `steem1…` and `0x…` forms of an address
are two encodings of the same 20 bytes. It is the only key type the `steemvmd` keyring supports
(`steemvmd keys list-key-types`).

**`ed25519`** is used only for the validator's **consensus key** (`priv_validator_key.json` in the node's `config`
folder). CometBFT uses it to sign blocks and votes. The chain's consensus parameters accept only `ed25519`
validator keys. It never holds funds and is not managed by the keyring.

</details>

<details>

<summary><b>Is a SteemVM key the same as my Steem key?</b></summary>

No. Steem accounts use their own keys (owner, active, posting, memo, with `STM…` public keys) on the Steem blockchain.
A SteemVM account is an `eth_secp256k1` key. The two are linked only through the name service, when you send
`svm-register <address>` from your Steem account and confirm it from the SteemVM address.
Until v0.0.9, validators also had to publish their Steem public keys in their validator `details`; from v0.0.9 this
is no longer required.
The validator's oracle client uses the Steem **active** key only, and refuses to start with an owner key,
posting key or master password.

</details>

<details>

<summary><b>Where can I find the Protobuf definitions for SteemVM?</b></summary>

SteemVM's own messages and queries are in the
[`proto/`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/proto) folder of the
repository (packages `steemvm.steembridge.v1`, `steemvm.oracle.data.v1`, `steemvm.oracle.v1` and
`steemvm.steemvm.v1`). The EVM, fee market and ERC-20 definitions come from
[cosmos/evm](https://github.com/cosmos/evm/tree/v0.7.5/proto), and the standard modules from the
[Cosmos SDK](https://github.com/cosmos/cosmos-sdk/tree/main/proto).

</details>

<details>

<summary><b>Is there a public testnet?</b></summary>

No. SteemVM has no public testnet at this time. Use a [local network](/develop/testnet) for testing.
Note that a local `steemvmd` chain also reports EVM chain ID `81630`, the same as mainnet, so never sign
transactions on a local chain with a key that holds mainnet funds.

</details>
