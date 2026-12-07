---
sidebar_position: 4
---

# Multi Node

Following this page, you can generate the files for a local network of several validator nodes on one machine.
This setup can be useful for developers who want to test their applications and protocol features with real
consensus between several validators.

SteemVM has no public testnet and no ready-made multi-node Docker setup. `steemvmd` has a `multi-node` command that
writes the node directories for you. It comes from the Ignite scaffold and is not part of SteemVM's operator
workflow, so read the [caveats](#before-you-start-the-nodes) below before you use its output.

:::note
Create every validator of a local network at genesis. On a running SteemVM chain, `MsgCreateValidator` is only
accepted for an operator who owns an active Steem name link (before v0.0.9, also with its Steem public keys in
`details`), and name
links come from Steem through the oracle. Genesis validators skip that check. Validators added later must pass it,
unless `steembridge` `name_service_enabled` is `false` in the genesis.
:::

:::danger Replay risk
Every SteemVM chain reports EVM chain ID 81630 (`0x13ede`), the same as mainnet: the value is a constant in the
binary. An Ethereum transaction signed on a local network is also valid on mainnet and can be replayed there. Never
use a key that holds mainnet funds on a local network.
:::

### Generate the node directories

```bash
steemvmd multi-node \
  --v 4 \
  --output-dir ./.testnets \
  --chain-id steemvm-local-1 \
  --validators-stake-amount 100000000000000000000,100000000000000000000,100000000000000000000,100000000000000000000
```

This creates `./.testnets/validator0` … `./.testnets/validator3`. Each directory is a node home with its own keys,
`config.toml`, `app.toml` and the shared `genesis.json`, and has a `key_seed.json` with the mnemonic of that
validator's account (stored in a `test` keyring in the same directory).

| Flag | Default | Meaning |
| --- | --- | --- |
| `--v` | `4` | Number of validators |
| `-o`, `--output-dir` | `./.testnets` | Where to write the node directories |
| `--chain-id` | random `chain-xxxxxx` | Cosmos chain ID of the network |
| `--validators-stake-amount` | `100000000` for each | Self-delegation of each validator, in `asteem`, comma-separated |
| `--list-ports` | `26657,26654,26651,…` | CometBFT RPC port of each node |
| `--node-dir-prefix` | `validator` | Prefix of the node directory names |
| `--starting-ip-address` | `localhost` | Host used in the persistent peer list |
| `--minimum-gas-prices` | `0.0001asteem` | Written to each `app.toml` |
| `--key-type` | `eth_secp256k1` | Key algorithm of the validator accounts |
| `--keyring-backend` | `test` | Keyring of the validator accounts |

:::warning
Pass `--validators-stake-amount` in whole STEEM, as above (100 STEEM = `100000000000000000000asteem`). One unit of
voting power is `10^18 asteem` (1 STEEM) on SteemVM, so the flag's default of `100000000asteem` gives a validator no
voting power at all. Each validator account is funded with 500 STEEM at genesis, so keep each stake at or below that.
:::

### Ports

Each node `i` (starting at 0) gets its own ports, so all of them can run on one host:

| Node | P2P | CometBFT RPC | ABCI (proxy_app) | gRPC | Prometheus |
| ---- | --- | ------------ | ---------------- | ---- | ---------- |
| `validator0` | `26656` | `26657` | `26658` | `9090` | `26660` |
| `validator1` | `26653` | `26654` | `26655` | `9088` | `26661` |
| `validator2` | `26650` | `26651` | `26652` | `9086` | `26662` |
| `validator3` | `26647` | `26648` | `26649` | `9084` | `26663` |

The persistent peer list and `allow_duplicate_ip = true` are already set in every `config.toml`. The REST API is
disabled, and EVM JSON-RPC ports are not assigned: give each node its own `--json-rpc.address` and
`--json-rpc.ws-address` if you turn JSON-RPC on, e.g. `8545`/`8546` for node 0 and `8547`/`8548` for node 1.

### Before you start the nodes

The command builds the genesis from the plain module defaults. It does **not** apply the SteemVM defaults that
[`steemvmd init`](./single-node.mdx#initialize-the-chain) writes, and it adds an extra `testtoken` balance to each
account. Before you start the network, edit `genesis.json` (the same file in every node directory) to match what
`steemvmd init` produces:

- bank denom metadata for `asteem` and `asbd`;
- `evm.params.active_static_precompiles` with the SteemVM precompiles;
- `steembridge.params`: `bridge_enabled`, `bridge_out_enabled` and `name_service_enabled` set to `true`;
- `mint` parameters and minter set to zero (no inflation);
- `feemarket.params.min_gas_price` and `base_fee` set to `"1000000000.000000000000000000"`.

The exact values are in
[`cmd/steemvmd/cmd/init_genesis_defaults.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/cmd/steemvmd/cmd/init_genesis_defaults.go).
The simplest way to get them is to run `steemvmd init` in a scratch home and copy the sections over.

Also compare each node's `app.toml` with
[`Instructions/app.toml.example`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/app.toml.example):
set `minimum-gas-prices = "1000000000asteem"` and check that `[evm] evm-chain-id = 81630`.

### Start the nodes

Start each node from its own directory, for example in separate terminals:

```bash
steemvmd start --home ./.testnets/validator0
steemvmd start --home ./.testnets/validator1
steemvmd start --home ./.testnets/validator2
steemvmd start --home ./.testnets/validator3
```

The chain starts producing blocks once validators with more than 2/3 of the voting power are online.

### Keys & Accounts

To interact with a node, use the keyring in its directory:

```bash
steemvmd keys list --keyring-backend test --home ./.testnets/validator0
```

The mnemonic of each validator account is in `./.testnets/validatorN/key_seed.json`. Import it into MetaMask to use
the same account from the EVM side.

### Stop and reset

Stop the nodes with `Ctrl+C`. To start over, delete the output directory:

```bash
rm -rf ./.testnets
```
