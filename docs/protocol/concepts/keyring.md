---
sidebar_position: 7
---

# Keyring

Create, import, export and delete keys using the CLI keyring.

The keyring holds the private/public key pairs that `steemvmd` uses to sign transactions, such as a validator
operator's account key. The private keys can be stored in different places, called ["backends"](#keyring-backends),
such as an encrypted file or the operating system's own key store.

:::tip
For a refresher on private keys and mnemonics, see [Key Management](./key-management.md).
:::

:::note
A running SteemVM node does **not** use the keyring. `steemvmd start` runs with an empty in-memory keyring, and
consensus signing uses `priv_validator_key.json`. The keyring is only opened by commands that sign (`tx`, `keys`),
which run as separate processes. So the node's JSON-RPC server can never unlock an account.
:::

## Add keys

You can use the following commands for help with the `keys` command and for more information about a particular
subcommand, respectively:

```bash
steemvmd keys
```

```bash
steemvmd keys [command] --help
```

To create a new key in the keyring, run the `add` subcommand with a `<key_name>` argument.

```bash
steemvmd keys add dev0

# Put the generated address in a variable for later use.
MY_ADDRESS=$(steemvmd keys show dev0 -a)
```

This command generates a new 24-word mnemonic phrase, stores the key in the backend, and prints information about
it. If this key will hold value, write the mnemonic phrase down somewhere safe!

The keyring generates `eth_secp256k1` keys, at BIP44 coin type 60. It is the only key type `steemvmd keys` supports
(`steemvmd keys list-key-types`), so the `--key-type eth_secp256k1` flag in SteemVM's guides is only a safeguard.

:::tip
**Note**: The Ethereum address of a key is the last 20 bytes of the `Keccak-256` hash of its uncompressed public key,
as on Ethereum. The `steem1…` address is the same 20 bytes in bech32.
:::

:::warning
**NOTE**: Plain Cosmos `secp256k1` keys are not supported on SteemVM: they cannot sign Ethereum transactions and
derive a different address from the same mnemonic.
:::

## Keyring Backends

Choose the backend with `--keyring-backend`, or set it once in `~/.steemvm/config/client.toml`
(`keyring-backend = "..."`). The SDK's default is `os`. SteemVM's Docker setup uses `test`
(see [the trade-offs](#which-backend-for-a-steemvm-validator) below).

### OS

The `os` backend relies on the operating system's credential store to keep keys secure.
Typically, the operating system's credential sub-system handles password prompts, private key storage and user
sessions according to the user's password policies. The most popular ones are:

- macOS: [Keychain](https://support.apple.com/en-gb/guide/keychain-access/welcome/mac)
- Windows: [Credentials Management API](https://learn.microsoft.com/en-us/windows/win32/secauthn/credentials-management)
- GNU/Linux:
    - [libsecret](https://gitlab.gnome.org/GNOME/libsecret)
    - [kwallet](https://invent.kde.org/frameworks/kwallet)

`os` is a good choice on a desktop. It usually does **not** work on a headless server or inside a Docker container,
which have no credential service. Use `file` (or `test`) there.

### File

The `file` backend stores the keyring encrypted inside the node home (`~/.steemvm/keyring-file`). It asks for a
password each time it is opened, which may happen several times in a single command. In scripts you can feed the
password like this:

```bash
# assuming that KEYPASSWD is set in the environment
yes $KEYPASSWD | steemvmd keys add me --keyring-backend file
yes $KEYPASSWD | steemvmd keys show me --keyring-backend file
```

:::tip
The first time you add a key to an empty keyring, you will be prompted to type the password twice.
:::

`new-validator.sh` and `reset.sh` support it: run them with `KEYRING=file`.

### Password Store

<!--markdown-link-check-disable-next-line-->
The `pass` backend uses the [pass](https://www.passwordstore.org/) utility to manage on-disk encryption of keys'
sensitive data and metadata. Keys are stored inside `gpg` encrypted files within app-specific directories.

:::tip
**`pass`** uses [GnuPG](https://gnupg.org/) for encryption. `gpg` automatically invokes the `gpg-agent` daemon,
which caches GnuPG credentials. See the `gpg-agent` man page to configure cache parameters such as credentials TTL
and passphrase expiration.
:::

The password store must be set up before first use:

```sh
pass init <GPG_KEY_ID>
```

Replace `<GPG_KEY_ID>` with your GPG key ID.

### KDE Wallet Manager

The `kwallet` backend uses `KDE Wallet Manager`, installed by default on GNU/Linux distributions that ship KDE
as their desktop environment. See [KWallet Manager](https://apps.kde.org/kwalletmanager5/).

### Test

The `test` backend is a password-less variant of the `file` backend. Keys are stored **unencrypted** on disk
(`~/.steemvm/keyring-test`). Anyone who can read that folder controls the keys.

### In Memory

The `memory` backend keeps keys in memory only; they are deleted when the program exits.
It is for tests and tooling, not for keys you need to keep.

## Which backend for a SteemVM validator?

SteemVM's validator scripts (`new-validator.sh`) and guide use **`--keyring-backend test`** by default, and the
node's `client.toml` template sets `keyring-backend = "test"`. That is a deliberate convenience, so be clear about
what it means:

* **The validator account key is on disk unencrypted.** Anyone with root on the server, or a copy of the node home
  folder or its backups, can take it.
* **The oracle client needs that same key anyway.** It signs bridge attestations and price votes with the validator's
  account key, which you put in `oracle/.env` as `ORACLE_PRIVATE_KEY` (plain text). So on a validator host the key
  is already "hot", and an encrypted keyring adds less protection than it would on a desktop.
* **No prompts** means the scripts, `update.sh` and `reset.sh` can run unattended.

To reduce the risk:

* Keep only the self-stake and a little STEEM for gas on this key; hold other funds in another wallet.
* Lock down the host (SSH keys only, firewall, updates) and protect backups of `~/.steemvm` and `oracle/.env`.
* Back up the mnemonic offline: it is the only way to recover the key.
* If you prefer an encrypted keyring, run the scripts with `KEYRING=file`. You then type a password when the
  scripts need the keyring, and still have to give the oracle its key.

:::danger
**DANGER**: Never use the `test` backend on a machine that exposes an unlockable account over JSON-RPC.
SteemVM nodes don't (the node runs with an empty keyring, and `allow-insecure-unlock` is off by default since
release v0.0.9), but keep it that way.

Ref: [Security Advisory: Insecurely configured geth can make funds remotely accessible](https://blog.ethereum.org/2015/08/29/security-alert-insecurely-configured-geth-can-make-funds-remotely-accessible/)
:::
