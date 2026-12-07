# `erc20`

:::tip
**Note:** Working on a governance proposal related to the ERC-20 module? See
[Drafting a proposal](../steemvmd-cli/proposal-draft.md).
:::

## Abstract

This document specifies the `erc20` module of [cosmos/evm](https://github.com/cosmos/evm) (v0.7.5) as SteemVM uses it.
The module keeps a registry of **token pairs**: a bank coin and an ERC-20 contract address that represent the same
asset in the Cosmos and EVM parts of the chain.

There are two kinds of token pair:

- **Native coins** (owner `OWNER_MODULE`). The ERC-20 is not a contract but a precompile that reads and writes the
  coin's bank balance directly, so there is a **single token representation**: one balance, visible as a bank coin
  and as an ERC-20. Nothing needs to be converted. SteemVM's bridged SBD works this way.
- **Native ERC-20s** (owner `OWNER_EXTERNAL`). A real ERC-20 contract deployed on SteemVM, registered so that its
  tokens can be converted to and from a bank coin (for example to send them over IBC). Conversion escrows the tokens
  in the module and mints coins, and the reverse.

STEEM itself is not a token pair: `asteem` is the EVM's native gas token (`msg.value`, `eth_getBalance`).

## SteemVM token pairs

| Denom | ERC-20 address | Owner | Enabled |
| --- | --- | --- | --- |
| `asbd` (bridged SBD, 18 decimals) | `0x0000000000000000000000000000000000000901` | `OWNER_MODULE` | `true` |

The SBD pair is registered by the chain itself when it starts from genesis (`app/register_sbd.go`, called from
`InitChainer`): the module stores the pair and enables a dynamic ERC-20 precompile at `0x…0901`, and the bank gets
`asbd` metadata (symbol `SBD`, display denom `sbd`, 18 decimals). It is the only token pair on mainnet. Wallets and
contracts use it like any ERC-20: `balanceOf`, `transfer`, `approve`, `transferFrom`. See
[SBD ERC-20](/develop/smart-contracts/sbd-erc20).

Check the live list with
[`https://api.steemvmscan.com/cosmos/evm/erc20/v1/token_pairs`](https://api.steemvmscan.com/cosmos/evm/erc20/v1/token_pairs).

## Contents

1. **[Concepts](#concepts)**
2. **[State](#state)**
3. **[State Transitions](#state-transitions)**
4. **[Transactions](#transactions)**
5. **[Events](#events)**
6. **[Parameters](#parameters)**
7. **[Clients](#clients)**

## Concepts

### Token Pair

A token pair is the mapping between a bank denomination and an ERC-20 contract address. It records which side is
the original (the owner), and whether the pair is enabled. The "pair" does not imply an exchange: both sides stand
for the same asset.

### Token Pair Registration

Pairs are created in three ways:

1. **By the chain itself**, for a native coin. SteemVM registers `asbd` at genesis this way, at a fixed address.
2. **By `MsgRegisterERC20`**, for an ERC-20 contract. On SteemVM, `permissionless_registration` is `true`, so **any
   account** may register any ERC-20 contract, without a governance proposal. The module reads the contract's
   `name`, `symbol` and `decimals` and creates bank metadata and a new denomination for it.
3. **Automatically, for incoming IBC coins.** The transfer stack includes the erc20 middleware: when an `ibc/…`
   voucher without a pair arrives, it is registered as a native coin with a dynamic ERC-20 precompile. No IBC
   channels exist on mainnet yet.

### Token Pair Modifiers

Governance can disable or re-enable conversions of a pair with `MsgToggleConversion`, and switch the whole module
off with the `enable_erc20` parameter.

### Token Conversion

Conversion applies to pairs owned by an external ERC-20 contract:

- `MsgConvertERC20` moves ERC-20 tokens from the sender into the module's escrow and mints the same amount of the
  bank coin to the receiver.
- `MsgConvertCoin` burns the bank coin and releases the escrowed ERC-20 tokens to the receiver.

For native coin pairs, such as SBD, both messages fail with "native conversion disabled": there is nothing to convert,
because the ERC-20 balance *is* the bank balance.

### Malicious Contracts

Registration is permissionless, so a registered contract can be anything. A malicious or buggy ERC-20 can, for
example, report balances that don't match transfers, change its behaviour after registration, or self-destruct. The
module defends itself where it can: after each conversion it checks that the balances changed by exactly the
expected amount, rejects unexpected `Approval` events, and removes a pair whose contract no longer has code. It can't
make a bad token good. Check a contract before you convert tokens of it.

## State

### State Objects

| Object | Description |
| --- | --- |
| `TokenPair` | `erc20_address`, `denom`, `enabled`, `contract_owner` |
| Token pair by ERC-20 | Index from contract address to pair ID |
| Token pair by denom | Index from denomination to pair ID |
| `Allowance` | ERC-20 allowances of precompile tokens: `erc20_address`, `owner`, `spender`, `value` |
| Native and dynamic precompiles | Addresses of the ERC-20 precompiles the module serves |

```protobuf
enum Owner {
  OWNER_UNSPECIFIED = 0; // invalid
  OWNER_MODULE = 1;      // native coin, ERC-20 precompile
  OWNER_EXTERNAL = 2;    // external ERC-20 contract
}

message TokenPair {
  string erc20_address = 1;
  string denom = 2;
  bool enabled = 3;
  Owner contract_owner = 4;
}
```

### Genesis State

```protobuf
message GenesisState {
  Params params = 1;
  repeated TokenPair token_pairs = 2;
  repeated Allowance allowances = 3;
  repeated string native_precompiles = 4;
  repeated string dynamic_precompiles = 5;
}
```

The mainnet genesis file has no token pairs; the SBD pair is added by `InitChainer` when the chain starts.

## State Transitions

### Register an ERC-20

1. The signer submits `MsgRegisterERC20` with one or more contract addresses (any signer while
   `permissionless_registration` is `true`, otherwise only the gov authority).
2. The module checks that `enable_erc20` is on and that the contract isn't registered yet.
3. It queries the contract's metadata, creates bank denom metadata, and stores an `OWNER_EXTERNAL` pair.

### Convert an ERC-20 to a coin

1. The sender's tokens are transferred to the module address by calling the contract.
2. The module checks the balance change and the logs.
3. It mints the same amount of the bank coin to the receiver.

### Convert a coin back to an ERC-20

1. The coins are moved to the module account.
2. The module transfers the escrowed tokens to the receiver and checks the balance change.
3. It burns the coins.

## Transactions

### `MsgConvertERC20`

```protobuf
message MsgConvertERC20 {
  string contract_address = 1; // registered ERC-20 contract
  string amount = 2;           // amount of tokens
  string receiver = 3;         // bech32 address that receives the coins
  string sender = 4;           // hex address that owns the tokens
}
```

### `MsgConvertCoin`

```protobuf
message MsgConvertCoin {
  cosmos.base.v1beta1.Coin coin = 1; // coin whose denom is in a token pair
  string receiver = 2;               // hex address that receives the tokens
  string sender = 3;                 // bech32 owner of the coins
}
```

Both fail if `enable_erc20` is off, the pair is disabled, or the pair is a native coin.

### `MsgRegisterERC20`

```protobuf
message MsgRegisterERC20 {
  string signer = 1;
  repeated string erc20addresses = 2;
}
```

### `MsgToggleConversion` (governance)

Enables or disables a pair, identified by its contract address or denomination. Signed by the gov module account,
so it is sent in a governance proposal.

### `MsgUpdateParams` (governance)

Replaces the module parameters. Signed by the gov module account.

## Events

| Type | Attribute Key | Attribute Value |
| --- | --- | --- |
| `register_erc20` | `cosmos_coin` | `{denom}` |
| `register_erc20` | `erc20_token` | `{erc20Address}` |
| `register_erc20_extension` | `source_channel`, `erc20_token`, `cosmos_coin` | IBC auto-registration |
| `toggle_token_conversion` | `cosmos_coin`, `erc20_token` | Pair toggled |
| `convert_erc20` | `sender`, `receiver`, `amount`, `cosmos_coin`, `erc20_token` | Conversion |
| `failed_convert_erc20` | | A conversion that failed during IBC processing |

## Parameters

| Key | Type | Mainnet value | Description |
| --- | --- | --- | --- |
| `enable_erc20` | bool | `true` | Turns token pair registration and conversion on or off |
| `permissionless_registration` | bool | `true` | Lets any account register an ERC-20 contract |

Live values: `steemvmd q erc20 params` or
[`https://api.steemvmscan.com/cosmos/evm/erc20/v1/params`](https://api.steemvmscan.com/cosmos/evm/erc20/v1/params).

## Clients

### CLI

#### Queries

| Command | Description |
| --- | --- |
| `steemvmd q erc20 token-pairs` | All registered token pairs |
| `steemvmd q erc20 token-pair TOKEN` | One pair, by contract address or denom |
| `steemvmd q erc20 params` | Module parameters |

```bash
steemvmd q erc20 token-pair asbd
```

#### Transactions

| Command | Description |
| --- | --- |
| `steemvmd tx erc20 register-erc20 [CONTRACT_ADDRESS...]` | Register one or more ERC-20 contracts |
| `steemvmd tx erc20 convert-erc20 CONTRACT_ADDRESS AMOUNT [RECEIVER]` | ERC-20 → coin. Receiver defaults to the sender |
| `steemvmd tx erc20 convert-coin COIN [RECEIVER_HEX]` | Coin → ERC-20. Receiver defaults to the sender |

Toggling a pair and changing parameters have no direct commands: submit the message in a governance proposal.

### gRPC and REST

| Query | REST endpoint |
| --- | --- |
| `cosmos.evm.erc20.v1.Query/TokenPairs` | `/cosmos/evm/erc20/v1/token_pairs` |
| `cosmos.evm.erc20.v1.Query/TokenPair` | `/cosmos/evm/erc20/v1/token_pairs/{token}` |
| `cosmos.evm.erc20.v1.Query/Params` | `/cosmos/evm/erc20/v1/params` |
