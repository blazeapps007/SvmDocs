---
sidebar_position: 1
---

# Validator Security

Each validator is encouraged to run its operations independently, as diverse setups increase the resilience of the
network. Validator candidates should put aside meaningful time to guarantee a secure validator launch.

In this section, you can learn about best practices for operating a SteemVM validator securely without sacrificing
block sign performance. This includes how to protect the four kinds of keys a SteemVM validator holds, run a cluster
of nodes with remote signing, mitigate the risk of double signing and protect the network against DDoS attacks with
sentry nodes.

Also, a [validator security checklist](./validator-security-checklist.md) is provided
to conduct a survey on the current security measures of a validator.

## The Keys of a SteemVM Validator

| Key | Where it lives | What it controls |
|---|---|---|
| **Consensus key** (ed25519) | `~/.steemvm/config/priv_validator_key.json` | Signs blocks. A second node signing with it double-signs: 5% slash and a permanent tombstone |
| **Validator account key** (`eth_secp256k1`) | The node's keyring, and `oracle/.env` (`ORACLE_PRIVATE_KEY` or `ORACLE_MNEMONIC`) | Your self-stake and balance, staking transactions, attestations and price votes |
| **Steem active key** | `oracle/.env` (`ORACLE_STEEM_ACTIVE_WIF`) | Your Steem account's funds, and your approvals for `svm.bank` transactions |
| **Node key** | `~/.steemvm/config/node_key.json` | Your node's p2p identity only |

Your Steem **owner** key, **posting** key and **master password** never belong on the server. The oracle client
refuses to start if one of them is configured.

The setup scripts use the `test` keyring backend, which stores the account key unencrypted in
`~/.steemvm/keyring-test`. From v0.0.9 a running `steemvmd start` holds no account keys at all (it gets an empty
keyring, and `allow-insecure-unlock` is off by default), so the node's JSON-RPC can't unlock an account. Still, anyone
with access to the host can read the keyring and `oracle/.env`: lock the host down and keep on the validator account
only what it needs. `new-validator.sh` accepts `KEYRING=file` or `KEYRING=os` for a password-protected keyring, but the
`unjail.sh` cron can only sign with the `test` keyring.

A Ledger can't hold the validator account key: v0.0.9 doesn't support EIP-712 signing of Cosmos transactions, which
`steemvmd tx --ledger` relies on.

## Horcrux

Horcrux is a [multi-party-computation (MPC)](https://en.wikipedia.org/wiki/Secure_multi-party_computation)
signing service for CometBFT nodes that improves your validator infrastructure in terms of security and availability.
It offers:

- a cluster of signer nodes in place of a single remote signer, enabling high availability for block signing through
  fault tolerance;
- protection of your validator's consensus key by splitting it across multiple private signer nodes using threshold
  ed25519 signatures;
- added security and availability without sacrificing block sign performance.

See the [Horcrux documentation](https://github.com/strangelove-ventures/horcrux/blob/main/docs/migrating.md)
to learn how to upgrade your validator infrastructure with Horcrux.

## Hardware HSM

It is mission-critical that an attacker cannot steal a validator's consensus key.
If this is possible, it puts the entire stake delegated to the compromised validator at risk.
Hardware security modules are an important strategy for mitigating this risk.

SteemVM consensus keys are `ed25519` (the chain's consensus params allow only `ed25519` validator keys), so an HSM
must support `ed25519` signatures. The [YubiHSM 2](https://www.yubico.com/products/hardware-security-module/)
supports `ed25519` and can be used with this YubiKey [library](https://github.com/iqlusioninc/yubihsm.rs).

:::info
**IMPORTANT**:
The YubiHSM can protect a private key but **cannot ensure** in a secure setting that it won't sign the same block twice.
:::

An HSM protects only the consensus key. The validator account key and the Steem active key are used by the oracle
client, which keeps them in `oracle/.env`.

## CometBFT KMS

[tmkms](https://github.com/iqlusioninc/tmkms) is a signature service for CometBFT validators with support for Hardware
Security Modules (HSMs), such as YubiHSM 2 and Ledger. It is intended to be run alongside validators, ideally on
separate physical hosts, providing defense-in-depth for online validator signing keys, double signing protection, and
a central signing service that can be used when operating validators on several chains.

Learn how to set up a Key Management System for SteemVM with tmkms [here](./tendermint-kms.md).

## Sentry Nodes (DDoS Protection)

Validators are responsible for ensuring that the network can sustain denial-of-service attacks. One recommended way
to mitigate these risks is for validators to carefully structure their network topology in a so-called sentry node
architecture.

Validator nodes should only connect to full nodes they trust because they operate them themselves
or are run by other validators they know socially.
The validator can use private links to connect to sentry nodes in the cloud.
This shifts the burden of denial-of-service from the validator's node directly to its sentry nodes
and may require new sentry nodes to be spun up or activated to mitigate attacks on existing ones.

Sentry nodes can be quickly spun up or change their IP addresses.
Because the links to the sentry nodes are in private IP space,
an internet-based attack cannot disturb them directly.
This will ensure validator block proposals and votes always make it to the rest of the network.

:::tip
Read more about Sentry Nodes on the [forum](https://forum.cosmos.network/t/sentry-node-architecture-overview/454)
:::

To set up your sentry node architecture you can follow the instructions below.

Validator nodes should edit their `config.toml` (with Docker Compose, edit `Instructions/config.toml` and the node
home's `config/config.toml`):

```toml
# Comma separated list of nodes to keep persistent connections to
# Do not add private peers to this list if you don't want them advertised
persistent_peers = "<list of sentry nodes>"

# Set true to enable the peer-exchange reactor
pex = false
```

Sentry Nodes should edit their `config.toml`:

```toml
# Comma separated list of peer IDs to keep private (will not be gossiped to other peers)
# Example ID: 3e16af0cead27979e1fc3dac57d03df3c7a77acc@3.87.179.235:26656

private_peer_ids = "node_ids_of_private_peers"
```

The default `docker-compose.yml` already publishes only the p2p port `26656` on all interfaces; RPC, REST, gRPC and
EVM JSON-RPC bind to `127.0.0.1`. Serve public RPC from a separate full node that holds no account keys, never from
your validator.

## Validator Backup

It is **crucial** to back up your validator's keys. They are the only way to restore your validator in the event of a
disaster. Back up:

1. `~/.steemvm/config/priv_validator_key.json`, the consensus key (or the whole `config` folder).
2. The validator account's mnemonic. `new-validator.sh` writes it to `validator-mnemonic.txt` in the repository root
   (mode 600); move a copy offline. See [Key Management](/protocol/concepts/key-management).
3. `oracle/.env`, or at least the values you can't re-create.

[Backup and Migration](../operations/backup-and-migration.md) lists every item, how to copy the oracle's state volume,
and how to move a validator to a new server safely.

:::danger
Never run two nodes with the same `priv_validator_key.json`. Restoring a backup onto a new server while the old one
is still running makes your validator double-sign and get tombstoned.
:::

To see your validator's consensus public key and address:

```bash
docker exec steemvm-node /root/go/bin/steemvmd comet show-validator --home /root/.steemvm
docker exec steemvm-node /root/go/bin/steemvmd comet show-address --home /root/.steemvm
```

`./reset.sh` and `./update.sh --resync` wipe only chain data and never touch these keys. Never delete `~/.steemvm`
wholesale.

## Environment Variables

The node's server settings can be set through environment variables named after the executable: the prefix
`STEEMVMD_` followed by the setting in upper case, with `.` and `-` replaced by `_`. For example,
`STEEMVMD_MINIMUM_GAS_PRICES` overrides `minimum-gas-prices` in `app.toml`. The Docker setup also passes cosmovisor's
`DAEMON_*` variables (see [Automated Upgrades](../upgrades/automated-upgrades.md)).

Explicit command-line flags take precedence over environment variables, but environment variables take precedence
over your configuration files. For this reason, you must lock down your environment such that any critical
parameters are defined as flags on the binary, or prevent modification of the environment (including the
`environment:` section of `docker-compose.yml` and any repo-root `.env`).
