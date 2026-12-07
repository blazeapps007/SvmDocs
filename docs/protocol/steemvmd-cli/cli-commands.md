---
sidebar_position: 6
---

# CLI Commands

## CLI Flags

A list of commonly used flags of `steemvmd` is listed below:

| Option              | Description                                   | Type            | Default Value             |
| ------------------- | --------------------------------------------- | --------------- | ------------------------- |
| `--chain-id`        | Full Cosmos chain ID (`SteemVM-Manaslu-81630`) | `string`        | `""`                      |
| `--home`            | Directory for config and data                 | `string`        | `~/.steemvm`              |
| `--keyring-backend` | Select keyring's backend                      | `string`        | `"os"`                    |
| `--output`          | Output format                                 | `string`        | `"text"`                  |
| `--node`            | CometBFT RPC interface                        | `<host>:<port>` | `"tcp://localhost:26657"` |
| `--from`            | Name or address of account with which to sign | `string`        | `""`                      |
| `--gas-prices`      | Gas price for the tx (minimum `1000000000asteem`) | `string`     | `""`                      |

Values in `~/.steemvm/config/client.toml` replace these defaults. The `client.toml` that the SteemVM Docker setup
installs sets `chain-id = "SteemVM-Manaslu-81630"` and `keyring-backend = "test"`.

## Command list

A list of commonly used `steemvmd` commands. You can obtain the full list by using the `steemvmd -h` command.

| Command            | Description                                                     | Subcommands (example)                                                     |
| ------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `keys`             | Keys management (`eth_secp256k1` by default)                    | `list`, `show`, `add`, `add --recover`, `delete`, `unsafe-export-eth-key`, `unsafe-import-eth-key` |
| `tx`               | Transactions subcommands                                        | `bank send`, `steembridge bridge-out`, `staking delegate`, `gov vote`     |
| `query`            | Query subcommands                                               | `bank balances`, `steembridge params`, `oracledata exchange-rates`, `evm params` |
| `comet`            | CometBFT subcommands (alias `cometbft`)                         | `show-node-id`, `show-validator`, `show-address`, `version`, `unsafe-reset-all` |
| `config`           | Read and edit `app.toml`, `config.toml` and `client.toml`       | `view`, `get`, `set`, `diff`, `migrate`, `home`                           |
| `init`             | Initialize a node home (config files and genesis)               |                                                                           |
| `start`            | Run the full node                                               |                                                                           |
| `genesis`          | Genesis file utilities                                          | `add-genesis-account`, `gentx`, `collect-gentxs`, `validate`              |
| `status`           | Query a node for its status                                     |                                                                           |
| `version`          | Print the `steemvmd` version                                    |                                                                           |
| `export`           | Export state to JSON                                            |                                                                           |
| `rollback`         | Roll back the application and CometBFT state by one height      |                                                                           |
| `snapshots`        | Manage local state-sync snapshots                               |                                                                           |
| `prune`            | Prune application history states                               |                                                                           |
| `index-eth-tx`     | Index historical Ethereum transactions for JSON-RPC             | `backward`, `forward`                                                     |
| `multi-node`       | Initialize files for a local multi-validator testnet            |                                                                           |
| `in-place-testnet` | Turn a copy of a chain's state into a local single-validator testnet |                                                                       |
| `debug`            | Tools for debugging (addresses, keys, raw bytes)                |                                                                           |

## SteemVM module commands

Besides the standard Cosmos SDK, IBC and cosmos/evm modules, `steemvmd` has commands for SteemVM's own modules:

| Namespace     | Module                          | Example commands                                                                 |
| ------------- | ------------------------------- | -------------------------------------------------------------------------------- |
| `steembridge` | [x/oracle/bridge](../modules/steembridge.md) | `tx steembridge bridge-out`, `tx steembridge confirm-name`, `q steembridge resolve-name`, `q steembridge bridge-statistics` |
| `oracledata`  | [x/oracle/data](../modules/oracle.md)         | `q oracledata exchange-rates`, `q oracledata params`, `tx oracledata aggregate-exchange-rate-vote` |
| `steemvm`     | x/steemvm (placeholder)         | `q steemvm params`                                                               |

The parent `x/oracle` slashing engine has no CLI commands: it has no query service, and its only message
(`MsgUpdateParams`) is sent through a governance proposal.

:::tip
The SteemVM repository has a complete, source-checked reference of every `tx` and `query` subcommand:
[`docs/CLI_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/CLI_REFERENCE.md).
Validator attestation commands are walked through in
[`Instructions/ORACLE_COMMANDS.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/ORACLE_COMMANDS.md).
:::
