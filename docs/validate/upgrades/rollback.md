---
sidebar_position: 5
---

# Rollback

Learn how to roll back the chain version in the case of an unsuccessful chain upgrade.

In order to restore a previous chain version, the following data must be recovered by validators:

- the database that contains the state of the previous chain (in `~/.steemvm/data` by default)
- the `priv_validator_state.json` file of the validator (also in `~/.steemvm/data` by default)

If validators don't possess their database data, another validator should share a copy of the database. Validators will
be able to download a copy of the data and verify it before starting their node. If validators don't have the backup
`priv_validator_state.json` file, then those validators will not have double-sign protection on their first block.

:::warning
SteemVM's cosmovisor setup runs with `UNSAFE_SKIP_BACKUP=true`, so cosmovisor does **not** back up `data/` at the
upgrade height. If you want a rollback point, make your own backup shortly before the height: stop the node, copy
`~/.steemvm/data`, and start the node again. A rollback is a decision for the whole validator set; never roll back
your node alone.
:::

## Restoring State Procedure

1. First, stop your node.

```bash
docker compose stop steemvm
```

2. Then, copy the contents of your backup data directory back to the node home's `data` directory (by default
`~/.steemvm/data` on the host).

```bash
# Assumes the backup is stored in "backup/data"
rm -rf ~/.steemvm/data
cp -a backup/data ~/.steemvm/data
```

3. Next, point cosmovisor back at the previous version's binary. With the Docker setup, the previous binary is still
in the node home (`cosmovisor/genesis/bin` for the launch version, or `cosmovisor/upgrades/<prev_version>/bin`):

```bash
# e.g. back to the genesis binary
docker compose run --rm -T --entrypoint sh steemvm -c "ln -sfn genesis /root/.steemvm/cosmovisor/current"
```

Remove or rename the failed version's slot (`cosmovisor/upgrades/<new_version>`) so cosmovisor doesn't switch to it
again. Keep the node image on the previous version's tag as well.

On a bare-metal node, install the previous version instead:

```bash
# from the SteemVirtualMachine-EVM checkout
git checkout release/<prev_version>
make install
## verify version
steemvmd version
```

4. Finally, start the node.

```bash
docker compose up -d steemvm
```

Validators then need to coordinate how the chain continues, for example a new proposal that cancels or re-schedules
the upgrade, or a coordinated halt and restart.
