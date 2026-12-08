---
sidebar_position: 3
---

# List of Modules

Here is a list of the modules wired into the SteemVM chain (`app/app_config.go`, `app/evm.go`, `app/ibc.go`),
along with their documentation.

## SteemVM

- [steembridge](steembridge.md) (`x/oracle/bridge`) - The Steem ↔ SteemVM bridge (deposits, bridge-outs and
  refunds), bridge statistics, the fee split and the black-hole burn.
- [SvmNS](svmns.md) - The Steem name service: verified links from a Steem username to a SteemVM address, and the
  validator identity check built on them. Implemented in the same `x/oracle/bridge` package.
- [oracle](oracle.md) (`x/oracle` and `x/oracle/data`) - The unified oracle slashing engine, and the commit-reveal
  price feed for STEEM/USD, SBD/USD, STEEM/SBD and Steem's feed price.
- `steemvm` (`x/steemvm`) - A scaffolded placeholder module that holds only an empty parameter set
  (`steemvmd q steemvm params`, REST `/steemvm/steemvm/v1/params`).

## SteemVM changes to the app

These aren't modules, but they change how standard modules behave on SteemVM:

- [Ante handler](ante.md) (`app/ante_steembridge.go`) - SteemVM's Cosmos ante chain: fee-exempt validator
  attestations and name confirmations, and extra authz limits.
- [Staking and slashing](staking.md) (`app/stakinggate`) - The validator identity gate, and SteemVM's staking,
  slashing, distribution and mint parameters.
- [Governance](gov.md) - Governance parameters, what governance controls, and the proposal history.
- [Upgrades](upgrade.md) (`app/upgrades.go`) - Plan naming, the upgrade handlers `v0.0.3` to `v0.0.9`, and what the
  v0.0.9 upgrade does.
- [Fees, burn and supply](../fees-and-burn.md) - The fee split, the bridge fee and every burn.

## cosmos/evm

SteemVM runs [cosmos/evm](https://github.com/cosmos/evm) v0.7.5 (release v0.0.9; mainnet runs v0.7.3 until the
v0.0.9 upgrade).

- [evm](evm.md) (`x/vm`) - Smart contract deployment and execution, Ethereum transactions and precompiles.
- [erc20](erc20.md) - Token pairs between bank coins and ERC-20 tokens, including the SBD ERC-20 at `0x…0901`.
- [feemarket](feemarket.md) - Fee market implementation based on the EIP-1559 specification, with a 1 gwei floor.

## Cosmos SDK

SteemVM uses the following Cosmos SDK (v0.54.5) modules:

- [auth](https://docs.cosmos.network/sdk/v0.53/build/modules/auth) - Authentication of accounts and transactions.
- [authz](https://docs.cosmos.network/sdk/v0.53/build/modules/authz) -
  Authorization for accounts to perform actions on behalf of other accounts.
- [bank](https://docs.cosmos.network/sdk/v0.53/build/modules/bank) - Token transfer functionalities. Every module account
  is blocked from receiving funds.
- [consensus](https://docs.cosmos.network/sdk/v0.53/build/modules/consensus) - CometBFT consensus parameters.
- [distribution](https://docs.cosmos.network/sdk/v0.53/build/modules/distribution) - Fee distribution to stakers
  (`community_tax` is 0: the fee split is done by `steembridge`). See [Staking and slashing](staking.md#xdistribution).
- [epochs](epochs.md) - Runs timers (`minute`, `hour`, `day`, `week`). No SteemVM module subscribes to them.
- [evidence](https://docs.cosmos.network/sdk/v0.53/build/modules/evidence) - Evidence handling for double signing,
  misbehaviour, etc.
- [feegrant](https://docs.cosmos.network/sdk/v0.53/build/modules/feegrant) - Grant fee allowances for executing
  transactions.
- [genutil](https://github.com/cosmos/cosmos-sdk/tree/main/x/genutil) -
  Genesis utilities (`gentx`, `collect-gentxs`, …).
- [gov](https://docs.cosmos.network/sdk/v0.53/build/modules/gov) - On-chain proposals and voting. See
  [Governance](gov.md).
- [mint](https://docs.cosmos.network/sdk/v0.53/build/modules/mint) - Present but zeroed: SteemVM has **no inflation**.
  Every STEEM was bridged in from Steem.
- [params](https://docs.cosmos.network/sdk/v0.53/build/modules/params) - Legacy parameter store.
- [slashing](https://docs.cosmos.network/sdk/v0.53/build/modules/slashing) - Validator punishment for downtime and
  double signing. See [Staking and slashing](staking.md#xslashing-downtime-and-double-signing).
- [staking](https://docs.cosmos.network/sdk/v0.53/build/modules/staking) - Proof-of-Stake layer. SteemVM wraps its message
  server (`app/stakinggate`) so that creating or editing a validator requires a verified Steem identity. See
  [Staking and slashing](staking.md).
- [upgrade](https://docs.cosmos.network/sdk/v0.53/build/modules/upgrade) - Software upgrades handling and coordination.
  See [Upgrades](upgrade.md).
- [vesting](https://docs.cosmos.network/sdk/v0.53/build/modules/auth/vesting) - Standard SDK vesting accounts.

## IBC

SteemVM uses the following IBC modules from ibc-go v11.2.0. No IBC clients or channels exist on mainnet yet.

- core, with the `07-tendermint` and `06-solomachine` light clients
- [transfer](https://ibc.cosmos.network/main/apps/transfer/overview)
- [interchain-accounts](https://ibc.cosmos.network/main/apps/interchain-accounts/overview)
