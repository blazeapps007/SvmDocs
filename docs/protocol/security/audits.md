---
sidebar_position: 2
---

# Audits

**No third-party security audit of SteemVM has been published.** This covers SteemVM's own code: the Steem bridge and
name service (`x/oracle/bridge`), the price feed (`x/oracle/data`), the oracle slashing engine (`x/oracle`), the
validator identity gate (`app/stakinggate`), the custom ante handler (`app/ante_steembridge.go`), the `steembridge`
and `oracledata` precompiles, and the three off-chain oracle clients. Keep this in mind when you decide how much
value to bridge in or to secure with a contract on SteemVM.

What exists instead:

* The [security policy](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/SECURITY.md),
  which states what the chain enforces, what it trusts and the known risks (summarised in the
  [Security Overview](./index.md)).
* The test suite, run in CI on every pull request (`go vet` and the unit tests), with `govulncheck` as a separate job.
  Each release is also rehearsed before it ships; release v0.0.9, for example, was rehearsed on a copy of mainnet
  state, running the real v0.0.8 → v0.0.9 upgrade.
* All code is open source, so anyone can review it:
  [github.com/blazeapps007/SteemVirtualMachine-EVM](https://github.com/blazeapps007/SteemVirtualMachine-EVM).

## Upstream components

Most of SteemVM's code comes from upstream projects with their own security processes and published advisories.
SteemVM tracks their security releases:

* **cosmos/evm** (the EVM, fee market and ERC-20 modules, the JSON-RPC server and the standard precompiles):
  [security advisories](https://github.com/cosmos/evm/security/advisories) and
  [changelog](https://github.com/cosmos/evm/blob/main/CHANGELOG.md).
  Release v0.0.9 moves SteemVM from cosmos/evm v0.7.3 to **v0.7.5**, which fixes **31 advisories**:
  6 in [v0.7.4](https://github.com/cosmos/evm/releases/tag/v0.7.4) and 25 in
  [v0.7.5](https://github.com/cosmos/evm/releases/tag/v0.7.5). They cover the mempool, transaction checks,
  precompiles, EIP-712 signing, EVM state handling and the JSON-RPC server; several could crash a node or stall the
  chain with a crafted transaction. Until the v0.0.9 upgrade height, mainnet runs v0.0.8 with cosmos/evm v0.7.3.
* **Cosmos SDK** (v0.54.4): [security advisories](https://github.com/cosmos/cosmos-sdk/security/advisories).
* **CometBFT** (v0.39.4): [security advisories](https://github.com/cometbft/cometbft/security/advisories).
* **ibc-go** (v11.2.0): [security advisories](https://github.com/cosmos/ibc-go/security/advisories).
* **go-ethereum** (the EVM implementation used through cosmos/evm):
  [security advisories](https://github.com/ethereum/go-ethereum/security/advisories).
