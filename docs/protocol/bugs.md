---
sidebar_position: 5
---

# Bugs

SteemVM holds bridged STEEM and SBD, and its validators control the `svm.bank` gateway on Steem.
A bug in the chain, the bridge or the oracle clients can cost users real funds, so please report what you find.
Before you report, you may want to read the [Security Overview](./security/index.md),
which lists what the chain enforces and the risks that are already known.

## Security vulnerabilities

All reports are public, security vulnerabilities included. As the
[security policy](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/SECURITY.md)
says, open an issue on the
[SteemVM GitHub repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM/issues). There is no private
reporting channel. Give enough detail to reproduce the problem: the release (`steemvmd version`), the transactions or blocks involved,
and what you expected to happen.

## Other bugs

For bugs that don't put funds or the chain at risk (documentation errors, a script that fails, a confusing
error message), open an issue on the
[SteemVM GitHub repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM/issues).
Include the release you run, how you run the node (Docker Compose, cosmovisor or bare metal), the command you ran
and its output.

Bugs in an upstream component (cosmos/evm, the Cosmos SDK, CometBFT, ibc-go) can be reported upstream as well.
Follow that project's own security policy for vulnerabilities.
