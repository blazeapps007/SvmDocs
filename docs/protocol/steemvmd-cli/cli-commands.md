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

Besides the standard Cosmos SDK, IBC and cosmos/evm modules, `steemvmd` has commands for SteemVM's own modules. All
of them are generated by autocli from the modules' `autocli.go`; every `tx` command also takes the usual flags
(`--from`, `--chain-id`, `--gas`, `--gas-prices`, …) and every query `--node` and `--output`.

### `steembridge` (`x/oracle/bridge`)

See [steembridge](../modules/steembridge.md) and [SvmNS](../modules/svmns.md).

| Transaction | Signer | Fee |
| --- | --- | --- |
| `bridge-out [destination-steem-account] [amount-asteem] [memo] [asset]` | any account | normal fee |
| `confirm-name [registration-id]` | the registration's destination | exempt, up to 10 per address per block |
| `attest-deposit [txid] [op-index] [steem-block] [steem-timestamp] [steem-sender] [gateway-account] [amount-millisteem] [memo] [asset]` | bonded validator's account | exempt, shared cap of 100 per validator per block |
| `attest-withdrawal-payout [withdrawal-id] [steem-txid] [op-index] [steem-block] [steem-timestamp] [destination-steem-account] [memo] --amount-millisteem [amount] --asset [asset]` | bonded validator's account | exempt, shared cap |
| `submit-name-registration [txid] [op-index] [steem-block] [steem-timestamp] [steem-account] [gateway-account] [amount-millisteem] [memo]` | bonded validator's account | exempt, shared cap |

`asset` is `BRIDGE_ASSET_STEEM` or `BRIDGE_ASSET_SBD`. `bridge-out` takes its amount in the asset's base denom
(`asteem` or `asbd`), a whole multiple of `10^15`; attestations take Steem amounts in millisteem (`1.000 STEEM` →
`1000`). A transaction that doesn't qualify for the fee exemption pays the normal fee rather than failing, so validators
still pass `--gas-prices`. The attestation commands are normally sent by the [oracle client](/validate/oracle).

| Query | Returns |
| --- | --- |
| `params` | Bridge and name service parameters |
| `bridge-statistics` | `total_minted_asteem`, `total_burned_asteem`, `net_outstanding` (STEEM only) |
| `get-deposit [id]` (alias `show-deposit`), `list-deposit` | One deposit, all deposits (paginated) |
| `pending-deposits`, `minted-deposits` | Deposits by status |
| `deposit-by-txid [txid] [op-index]` | A deposit by its Steem transfer |
| `get-withdrawal [id]` (alias `show-withdrawal`), `list-withdrawal` | One withdrawal, all withdrawals |
| `requested-withdrawals`, `processed-withdrawals` | Withdrawals by status |
| `resolve-name [steem-account]` | The active link of a Steem username |
| `names-by-address [address]` | Active links of an address |
| `name-registration [id]`, `name-registration-by-txid [txid] [op-index]` | A name registration |
| `name-registrations-by-account [steem-account]` | Every registration of a name |
| `pending-name-registrations`, `awaiting-name-registrations` | Registrations by status |
| `awaiting-name-registrations-by-destination [address]` | Registrations an address can confirm |
| `validator-identity [validator-address]` | A validator's Steem username (and keys, if its `details` still has them) |

```bash
# Bridge 10 STEEM out to the Steem account alice
steemvmd tx steembridge bridge-out alice 10000000000000000000 "memo for alice" BRIDGE_ASSET_STEEM \
  --from mykey --chain-id SteemVM-Manaslu-81630 --gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem

# Follow it
steemvmd q steembridge requested-withdrawals --node https://rpc.steemvmscan.com:443
```

### `oracledata` (`x/oracle/data`)

See [oracle](../modules/oracle.md). `[validator]` is always the validator's `steem1…` **account** address, not its
`steemvaloper1…` address. These transactions are never fee-exempt.

| Command | Description |
| --- | --- |
| `tx oracledata aggregate-exchange-rate-prevote [validator] [hash]` | Commit: the first 40 hex characters of `sha256("salt:exchange_rates:validator")` |
| `tx oracledata aggregate-exchange-rate-vote [validator] [salt] [exchange-rates]` | Reveal in the next vote period, for example `Price_Feed:0.104,SBD/USD_External:0.389,…` |
| `q oracledata params` | `vote_period`, `vote_threshold`, `reward_band`, `miss_band`, `whitelist` |
| `q oracledata exchange-rates` | All finalized rates |
| `q oracledata exchange-rate [pair]` | One rate, for example `STEEM/USD_External` |
| `q oracledata aggregate-prevote [validator]` | A validator's pending commit |
| `q oracledata aggregate-vote [validator]` | A validator's revealed vote in the current period |

### `oracle` (`x/oracle`) and `steemvm` (`x/steemvm`)

The parent `x/oracle` slashing engine has no CLI commands: it has no query service, and its only message
(`MsgUpdateParams`) is sent through a governance proposal. Its effects show up in `q slashing signing-info` and
`q staking validator` (the `jailed` flag) and in `oracle_slash` events. `x/steemvm` is a placeholder with one query,
`q steemvm params`, which returns an empty parameter set.

### Governance-only messages

`MsgUpdateParams` of `steembridge`, `oracle`, `oracledata` and `steemvm` have no direct command (autocli skips them).
Put them in a proposal file and submit it with `tx gov submit-proposal`; see
[Drafting a proposal](proposal-draft.md) and [Governance](../modules/gov.md).

## Other notable commands

| Command | Notes |
| --- | --- |
| `tx evm raw [TX_HEX]` | Broadcast a signed Ethereum transaction through the Cosmos API |
| `tx evm send [from] [to] [amount]` | Send `asteem`; accepts `0x…` or `steem1…` addresses |
| `tx erc20 register-erc20 [CONTRACT_ADDRESS...]` | Permissionless on SteemVM |
| `tx erc20 convert-erc20`, `tx erc20 convert-coin` | Only for pairs owned by an ERC-20 contract; SBD needs no conversion |
| `q feemarket base-fee`, `q feemarket params` | The base fee stays at 1 gwei |
| `tx staking create-validator [validator.json]` | Moniker must be an active Steem name link of the operator, see [Staking and slashing](../modules/staking.md#validator-identity-gate) |
| `tx slashing unjail` | Also after an oracle jail, which has no lock time |
| `tx upgrade software-upgrade [name] --upgrade-height [h]` | Governance proposal, see [Upgrades](../modules/upgrade.md) |
| `q upgrade plan`, `q upgrade module-versions` | Scheduled upgrade, module consensus versions |

:::tip
The SteemVM repository has a complete, source-checked reference of every `tx` and `query` subcommand:
[`docs/CLI_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/CLI_REFERENCE.md).
Validator attestation commands are walked through in
[`Instructions/ORACLE_COMMANDS.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/ORACLE_COMMANDS.md).
:::
