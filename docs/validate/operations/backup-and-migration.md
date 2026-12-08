---
sidebar_position: 4
---

# Backup and Migration

What to back up, how to restore it, and how to move a validator to a new server without double-signing.

## What to Back Up

| Item | Where (Docker Compose setup) | Secret | Why |
|---|---|---|---|
| Consensus key | `~/.steemvm/config/priv_validator_key.json` | **Yes** | Signs blocks; your validator's consensus identity. Lose it and the validator can't sign again |
| Validator signing state | `~/.steemvm/data/priv_validator_state.json` | No | The last height, round and step signed. Protects against signing twice after a restore |
| Node key | `~/.steemvm/config/node_key.json` | Low | Your node's p2p identity (node ID). Keeping it keeps your peer address stable |
| Account key | The mnemonic, written by `new-validator.sh` to `validator-mnemonic.txt` (mode 600); the keyring in `~/.steemvm/keyring-test/` | **Yes** | Your operator account: self-stake, rewards, staking and governance transactions, attestations |
| Oracle configuration | `oracle/.env` (mode 600) | **Yes** | Holds the validator key (`ORACLE_PRIVATE_KEY` or `ORACLE_MNEMONIC`), your Steem active key, and your price API key |
| Oracle state | The `oracle-data` Docker volume | No | Steem scan cursor, price-feed commit, and the `svm.bank` signer's approval journal |
| Config | `~/.steemvm/config/app.toml`, `config.toml`, `client.toml` | No | Your settings; the templates can recreate them |
| Non-secret records | `validator.json`, `validator-address.txt` in the repository root | No | Convenience |

Chain data (`~/.steemvm/data/` except `priv_validator_state.json`) doesn't need a backup: a node can always
state-sync again.

Your Steem account's keys are not part of the SteemVM backup. Only the **active** key is on the server, in
`oracle/.env`. Keep the owner key and master password offline, as for any Steem account; they never belong on the
validator.

:::danger
Store backups of `priv_validator_key.json`, the mnemonic and `oracle/.env` encrypted and offline. Anyone with them
controls your validator account, can make your validator double-sign, and can sign Steem transactions with your active
key. After you have an offline copy of the mnemonic, remove `validator-mnemonic.txt` from the server.
:::

### Making the backup

The consensus key and node key don't change, so back them up once:

```bash
tar czf steemvm-keys-$(date +%F).tgz -C ~/.steemvm config/priv_validator_key.json config/node_key.json
```

Copy the archive and `oracle/.env` off the server over an encrypted channel (for example `scp`), then delete the local
archive. To find and copy the oracle volume:

```bash
docker volume ls | grep oracle-data              # e.g. steemvm_oracle-data
docker run --rm -v steemvm_oracle-data:/d -v "$PWD":/b debian:trixie-slim \
  tar czf /b/oracle-data.tgz -C /d .
```

The volume name is the Compose project name (by default the checkout's directory name) followed by `_oracle-data`.

## Moving a Validator to a New Server

The rule: **at no moment may two nodes run with the same `priv_validator_key.json`.** A second signer double-signs,
which slashes 5% and tombstones the validator permanently.

1. **Set up the new server** as a plain full node: install Docker, clone the repository, check out the release
   branch the network runs, configure state sync (see [State Sync](../setup-and-configuration/state-sync.md)) and
   start the node with `docker compose up -d`. On an empty node home the entrypoint creates a throwaway consensus key,
   which isn't bonded and signs nothing. Wait for `"catching_up": false`. Don't start an oracle yet.
2. **Stop the old validator for good.**

    ```bash
    # on the OLD server
    docker compose --profile go down     # or --profile python / --profile js: stops node and oracle
    ```

    `docker compose down` removes the containers, so `restart: unless-stopped` can't bring them back. If you can,
    also move `priv_validator_key.json` out of the old node home, so nothing can start it by accident.
3. **Copy the keys to the new server.** Stop the new node first (`docker compose stop steemvm`), then copy
   `priv_validator_key.json` and `node_key.json` into its `~/.steemvm/config/`. Copy the old
   `data/priv_validator_state.json` only if its height is higher than the new node's (`jq . <file>` shows it): the
   signing state makes the node refuse to sign a height it already signed.
4. **Copy the account key**: copy the old `~/.steemvm/keyring-test/` directory into the new node home. Or, once the
   node runs again (step 6), recover the key from the mnemonic:

    ```bash
    docker exec -it steemvm-node /root/go/bin/steemvmd keys add <key-name> --recover \
      --key-type eth_secp256k1 --keyring-backend test --home /root/.steemvm
    ```

5. **Copy `oracle/.env`** (mode 600) and, ideally, the `oracle-data` volume. If you can't copy the volume, wait until
   the old signer has been stopped for over an hour before starting the new one: the approval journal prevents
   double approvals of `svm.bank` payouts, and approvals expire after 58 minutes.
6. **Start the node** on the new server (`docker compose up -d`), wait for `"catching_up": false`, and check that it
   signs:

    ```bash
    docker exec steemvm-node /root/go/bin/steemvmd query slashing signing-info \
      "$(docker exec steemvm-node /root/go/bin/steemvmd comet show-validator --home /root/.steemvm)"
    ```

7. **Start the oracle** with the same profile you used before (`docker compose --profile go up -d`).
8. **Update peers** that list your old address. Your node ID stays the same if you kept `node_key.json`; the IP
   changes.

Keep the downtime short: the validator is jailed for downtime after it misses more than 50 of the last 100 blocks,
about 5 minutes. If it was jailed, run `./unjail.sh`.

## Restoring After a Disaster

If the server is lost:

1. Set up a new server and sync a node as in step 1 above.
2. Restore `priv_validator_key.json` and `node_key.json`. If you have no recent `priv_validator_state.json`, make sure
   the old server can never come back online before you start the new node.
3. Recover the account key from the mnemonic, restore `oracle/.env`, and start the node and one oracle.
4. Run `./unjail.sh --check`: a validator that was offline for more than a few minutes is jailed for downtime.

If the consensus key is lost and there is no backup, the validator can't sign blocks again. Keep an offline backup of
`priv_validator_key.json`.

## Rotating Keys

- **Steem active key.** `svm.bank` names validators by account, so you can change your Steem keys at any time without
  any change on `svm.bank`. Put the new active key in `ORACLE_STEEM_ACTIVE_WIF` and restart the oracle.
- **Validator account key.** Your operator address (`steemvaloper1…`) is the same key as your account address, and
  your Steem name link points at that address. A different account key means a different validator.
- **Consensus key.** Never copy it to a second machine as a "backup node". To protect it, see
  [CometBFT KMS](../security/tendermint-kms.md).
