---
sidebar_position: 2
---

# CometBFT KMS

[tmkms](https://github.com/iqlusioninc/tmkms) is a Key Management Service (KMS) that separates consensus key
management from CometBFT nodes. It provides:

- improved security and risk management policies;
- a unified API and support for various HSMs (hardware security modules);
- double signing protection (software or hardware based).

It is recommended that the KMS runs on a separate physical host. On this page you can learn how to set up tmkms for a
SteemVM validator.

:::warning
This is a brief walkthrough, not a comprehensive guide. A remote signer changes how your validator signs blocks: a
mistake can take your validator offline (downtime slashing) or make it double-sign (5% slash and a permanent
tombstone). Read the [tmkms documentation](https://github.com/iqlusioninc/tmkms) and test the setup on a local
network first. SteemVM has no public testnet.
:::

## What the KMS Signs

tmkms holds only the validator's **consensus key** (ed25519, the key in `priv_validator_key.json`). SteemVM's
consensus params accept only `ed25519` validator keys.

The other keys of a SteemVM validator are not handled by tmkms: the validator account key (`eth_secp256k1`) and your
Steem active key are used by the [oracle client](./../oracle) and stay in `oracle/.env`.

## Install tmkms

You will need the following prerequisites:

- **Rust** (stable): https://rustup.rs/
- **C compiler**: e.g. gcc, clang
- **pkg-config**
- **libusb** (1.0+), for USB HSMs. Install instructions for common platforms:
- Debian/Ubuntu

  ```bash
  apt install libusb-1.0-0-dev
  ```

- RedHat/CentOS

  ```bash
  yum install libusb1-devel
  ```

- macOS (Homebrew)

  ```bash
  brew install libusb
  ```

### Compile from source code

`tmkms` is compiled with the features for the signing backends you want. For example, with
[YubiHSM](https://www.yubico.com/products/hardware-security-module/) support:

```bash
git clone https://github.com/iqlusioninc/tmkms.git && cd tmkms
cargo build --release --features=yubihsm
```

Substitute `--features=softsign` for a software signer (key in a file on the KMS host), or
`--features=ledger` for the Ledger Tendermint validator app. You can also install with
`cargo install tmkms --features=yubihsm`.

If successful, it will produce the `tmkms` executable at `./target/release/tmkms`.

## Configuration

Create a configuration with `tmkms init`, then edit `tmkms.toml`. The example below is for a software signer; the
HSM-specific sections are described in the tmkms docs:

- [YubiHSM 2](https://github.com/iqlusioninc/tmkms/blob/main/README.yubihsm.md)
- [Example configuration](https://github.com/iqlusioninc/tmkms/blob/main/tmkms.toml.example)

```toml
[[chain]]
id = "SteemVM-Manaslu-81630"
key_format = { type = "bech32", account_key_prefix = "steempub", consensus_key_prefix = "steemvalconspub" }
state_file = "/path/to/kms/state/steemvm-consensus.json"

[[providers.softsign]]
chain_ids = ["SteemVM-Manaslu-81630"]
key_type = "consensus"
path = "/path/to/kms/secrets/steemvm-consensus.key"

[[validator]]
chain_id = "SteemVM-Manaslu-81630"
addr = "tcp://<validator-node-ip>:26659"
secret_key = "/path/to/kms/secrets/kms-identity.key"
reconnect = true
```

- `id` and `chain_id` must be the Cosmos chain ID, `SteemVM-Manaslu-81630`.
- `state_file` is the KMS's double-sign protection: it records the last height, round and step it signed. Keep it on
  persistent storage.
- `addr` points at the validator node's `priv_validator_laddr` (next section).
- Set `protocol_version` in `[[validator]]` if your tmkms version requires it for CometBFT v0.38+ nodes; see the tmkms
  docs for the value your version supports.

### Use your existing consensus key

A running validator must keep its consensus key. Import the existing `priv_validator_key.json` into the KMS rather
than generating a new key. For a software signer:

```bash
tmkms softsign import ~/.steemvm/config/priv_validator_key.json /path/to/kms/secrets/steemvm-consensus.key
```

For a YubiHSM, see the import instructions in the tmkms YubiHSM guide.

:::danger
After the import, no node may sign with that key directly any more. Stop the node, configure the KMS, then remove
`priv_validator_key.json` from any node that could start without the KMS. Two signers with the same key double-sign.
:::

Start the KMS:

```bash
tmkms start -c /path/to/tmkms.toml
```

## Node Configuration

Make the node listen for the KMS by setting `priv_validator_laddr` in its `config.toml`. With the Docker Compose setup,
edit `Instructions/config.toml` and the node home's `~/.steemvm/config/config.toml`:

```toml
# TCP or UNIX socket address for CometBFT to listen on for
# connections from an external PrivValidator process
priv_validator_laddr = "tcp://0.0.0.0:26659"
```

Port `26658` is already used by `proxy_app` in SteemVM's config template, so pick another port, such as `26659`.

With Docker Compose you must also publish that port from the `steemvm` service in `docker-compose.yml`. Bind it to a
private interface only, and firewall it so that only the KMS host can reach it: anyone who can connect to it can try
to act as your signer.

Restart the node. When the KMS connects, the node logs that it uses the remote signer and blocks are signed through
the KMS. Check that your validator still signs:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query slashing signing-info \
  $(docker exec steemvm-node /root/go/bin/steemvmd comet show-validator --home /root/.steemvm)
```

`missed_blocks_counter` must stay low. Your validator is jailed if it signs fewer than 50 of the last 100 blocks.
