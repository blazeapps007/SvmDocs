---
sidebar_position: 6
---

# Key Management

A mnemonic phrase, also known as a seed phrase, is a set of words used to recover or restore a crypto wallet.
It acts as a backup of your keys in case you lose access to the original wallet. The phrase is typically
12 or 24 words generated when you create a wallet, and it must be kept secure and private.

Blockchains have no central authority that can restore your funds. If you lose access to your wallet
(you forget your password, lose your device, or your server is wiped) and you don't have the mnemonic phrase,
your funds are gone.

Store your mnemonic phrase in a safe place, such as on paper or in a secure, encrypted digital store.
Keep copies in different locations so that you can recover your funds in an emergency.

:::note
**Mnemonic Phrase vs Private Key**

A mnemonic phrase generates private keys. One phrase can derive many private keys (one per HD path), each with its
own address and balance.

A private key is the secret that signs transactions for one address. It is derived from the mnemonic phrase and
is unique to each address.

If a private key leaks, its account is at risk. If a mnemonic phrase leaks, every account derived from it is at risk.
Protect both.
:::

## SteemVM keys and Steem keys

A SteemVM account key is an `eth_secp256k1` key (see [Accounts](./accounts.md)). Because SteemVM uses Ethereum's
coin type 60, the same mnemonic opens the same account in MetaMask and in `steemvmd`.

Your **Steem** account's keys (owner, active, posting, memo) are separate keys on a separate blockchain.
SteemVM never needs your Steem owner or posting key. Validators give their oracle client only their Steem
**active** key, which the oracle needs to sign for the `svm.bank` multisig; the client refuses to start with an
owner key, posting key or master password. See [Run the oracle client](/validate/oracle).

## Mnemonics from the SteemVM CLI

:::note
Before proceeding, make sure you have `steemvmd` installed, or run the commands inside the node container
(`docker exec -it steemvm-node /root/go/bin/steemvmd …`). See the [SteemVM CLI](/protocol/steemvmd-cli).
:::

When you create a new key, `steemvmd` prints a mnemonic phrase that can restore it. Back it up:

```bash
$ steemvmd keys add dev0
- address: steem1f6kjcv7ealkvjthrztxsn0ymasxynr2fx2uexl
  name: dev0
  pubkey: '{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"A5b1m8zdoS4xCrxm0GFaXYsxgyzCklj8GCeuT8WJrOpV"}'
  type: local


**Important** write this mnemonic phrase in a safe place.
It is the only way to recover your account if you ever forget your password.

<24 word mnemonic phrase>
```

To restore the key:

```bash
$ steemvmd keys add dev0-restored --recover
> Enter your bip39 mnemonic
<24 word mnemonic phrase>
- address: steem1f6kjcv7ealkvjthrztxsn0ymasxynr2fx2uexl
  name: dev0-restored
  ...
```

Use `--source <file>` to read the mnemonic from a file instead of typing it,
and `--no-backup` to not print the mnemonic (for example when others can see your screen).

## Export Key

### Armored (encrypted) private keys

To back up a key without its mnemonic phrase, export it as an encrypted, ASCII-armored private key.
You choose a passphrase that encrypts the export:

```bash
$ steemvmd keys export dev0
Enter passphrase to encrypt the exported key:
-----BEGIN TENDERMINT PRIVATE KEY-----
kdf: argon2
salt: 0DC136FB27F4AC42CE5DBDB78B85B1F9
type: eth_secp256k1

<encrypted private key>
-----END TENDERMINT PRIVATE KEY-----
```

Save the whole block, including the `BEGIN`/`END` lines, to a file such as `dev0.export`.

### Ethereum-formatted private keys

:::tip
**Note**: These keys are MetaMask-compatible. You can import the hex private key into MetaMask
("Import account" → "Private Key").
:::

```bash
steemvmd keys unsafe-export-eth-key dev0
```

This prints the **unencrypted** hex private key. Anyone who sees it controls the account, so don't paste it into
chats, issue trackers or shell history you share. Validators use this command once, to give their oracle client
its signing key (`ORACLE_PRIVATE_KEY` in `oracle/.env`).

## Import Key

### Armored (encrypted) private keys

```bash
$ steemvmd keys import dev0-imported ./dev0.export
Enter passphrase to decrypt your key:
```

### Ethereum-formatted private keys

```bash
steemvmd keys unsafe-import-eth-key dev0-imported <hex-private-key>
```

The private key is a command-line argument, so it can end up in your shell history. Clear it afterwards.

### Verification

Verify that your key has been restored:

```bash
$ steemvmd keys list
- address: steem1f6kjcv7ealkvjthrztxsn0ymasxynr2fx2uexl
  name: dev0
  pubkey: '{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"A5b1m8zdoS4xCrxm0GFaXYsxgyzCklj8GCeuT8WJrOpV"}'
  type: local
- address: steem1f6kjcv7ealkvjthrztxsn0ymasxynr2fx2uexl
  name: dev0-imported
  pubkey: '{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"A5b1m8zdoS4xCrxm0GFaXYsxgyzCklj8GCeuT8WJrOpV"}'
  type: local
```

The same mnemonic or private key always gives the same address.

## The validator's consensus key

A validator also has an `ed25519` **consensus key** in `~/.steemvm/config/priv_validator_key.json`, which signs
blocks. It is not in the keyring and has no mnemonic: back the file up yourself, keep it secret, and never run two
nodes with the same file at the same time (that is double signing, which is slashed by 5%).
See the [validator security checklist](/validate/security/validator-security-checklist).
