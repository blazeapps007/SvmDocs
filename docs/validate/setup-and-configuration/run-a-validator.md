---
sidebar_position: 1
---

# Run a Validator

Learn how to create, operate and maintain a SteemVM validator.

## Prerequisite Readings

- [Validator Overview](./../)
- [Validator Security](./../security)
- [Join Mainnet](./../mainnet)

:::tip
If you plan to use a Key Management System (KMS), you should go through these steps first:
[Using a KMS](./../security/tendermint-kms).
:::

The commands on this page use the Docker Compose setup, where the node runs in the `steemvm-node` container and its
home is `/root/.steemvm` inside the container (`~/.steemvm` on the host). On a bare-metal node, drop the
`docker exec steemvm-node /root/go/bin/` prefix and use your own `--home`. Replace `<key-name>` with your local key
name (the scripts name it after your Steem username).

## Create Your Validator

Creating a validator on SteemVM needs a Steem identity: your moniker must be your Steem username, that name must be
ACTIVE-linked to your validator key's address, and, until the v0.0.9 upgrade, `details` must carry the account's
public keys. The
[mainnet guide](./../mainnet) walks through it; `new-validator.sh` does all of it.

Your node's consensus public key goes into `validator.json`:

```bash
docker exec steemvm-node /root/go/bin/steemvmd comet show-validator --home /root/.steemvm
```

Then create the validator from `validator.json`:

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd tx staking create-validator /workspace/validator.json \
  --from <key-name> --keyring-backend test --home /root/.steemvm \
  --chain-id SteemVM-Manaslu-81630 --gas auto --gas-adjustment 1.5 \
  --gas-prices 1000000000asteem -y
```

:::tip
When specifying commission parameters, the `commission-max-change-rate` is used
to measure % *point* change over the `commission-rate`,
e.g. 1% to 2% is a 100% rate increase, but only 1 percentage point.
:::

:::tip
`min-self-delegation` is a strictly positive integer, in `asteem`, that represents the minimum amount of
self-delegated stake your validator must always have. The scripts use `1`. If your self-delegation falls below it,
the validator is jailed.
:::

## Add More Stake

`create-validator` only creates a validator; running it again won't top up your stake. To raise your self-stake,
delegate to your own validator from your operator key:

```bash
VALOPER=$(docker exec steemvm-node /root/go/bin/steemvmd keys show <key-name> --bech val -a \
  --keyring-backend test --home /root/.steemvm)

docker exec -it steemvm-node /root/go/bin/steemvmd tx staking delegate \
  "$VALOPER" 100000000000000000000asteem \
  --from <key-name> --keyring-backend test --home /root/.steemvm \
  --chain-id SteemVM-Manaslu-81630 --gas auto --gas-adjustment 1.5 \
  --gas-prices 1000000000asteem -y
```

`100000000000000000000asteem` is 100 STEEM (18 decimals). Delegating doesn't re-check your Steem identity. Bridge more
STEEM in from Steem first if you need it (send it to `svm.bank` with your address as the memo).

## Edit Validator Description

You can edit your validator's commission and public description with `tx staking edit-validator`. The identity rule
applies here too. An edit that leaves the moniker untouched is fine, but one that changes the moniker to a name that
isn't an ACTIVE name link owned by your operator address is rejected: you can't strip your identity after the fact.
Until the v0.0.9 upgrade height, a changed `details` must still carry valid `owner=STM…;active=STM…;posting=STM…`
keys; from v0.0.9 `details` is free text and you may change it freely.

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd tx staking edit-validator \
  --website="https://example.com" \
  --commission-rate="0.10" \
  --from <key-name> --keyring-backend test --home /root/.steemvm \
  --chain-id SteemVM-Manaslu-81630 --gas auto --gas-adjustment 1.5 \
  --gas-prices 1000000000asteem -y
```

**Note**: The `commission-rate` value must adhere to the following invariants:

* Must be between 0 and the validator's `commission-max-rate`
* Must not exceed the validator's `commission-max-change-rate` which is maximum
  % point change rate **per day**. In other words, a validator can only change
  its commission once per day and within `commission-max-change-rate` bounds.

If you later link a different Steem account, re-register and confirm the new name first, then set the new
`--moniker` (before v0.0.9, together with the new account's `--details`, `owner=STM…;active=STM…;posting=STM…`, in
one edit). Your oracle's `svm.bank` signer then needs that account's active key in `ORACLE_STEEM_ACTIVE_WIF`.

## View Validator Description

View the validator's information with these commands:

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd query staking validator <steemvaloper-address>
docker exec -it steemvm-node /root/go/bin/steemvmd query steembridge validator-identity <steemvaloper-address>
```

`validator-identity` reads back your recorded Steem identity; it also accepts a `steem1…` or `0x…` address.

## Track Validator Signing Information

To keep track of a validator's signatures in the past, use the `signing-info` command:

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd query slashing signing-info \
  "$(docker exec steemvm-node /root/go/bin/steemvmd comet show-validator --home /root/.steemvm)"
```

## Unjail Validator

A jailed validator is removed from the active set and earns nothing until it is unjailed. The repository's
`unjail.sh` reads the jail type from the chain and sends an unjail only when it can succeed:

```bash
git pull
./unjail.sh --check          # why it is jailed, and when an unjail can succeed
./unjail.sh                  # fix + unjail now if possible
./unjail.sh --install-cron   # every 10 min: unjail as soon as possible, keep the oracle caught up
```

| Jail type | What `unjail.sh` does |
|---|---|
| x/oracle (`bridge_duty_floor`, `price_duty_floor`, `below_min_valid`) | No lock time: fixes the oracle, catches its scan cursor up, then unjails |
| Downtime (missed blocks) | Waits until `jailed_until` (10 minutes after the jail); the cron unjails then |
| Self-delegation below `min_self_delegation` | Stops: delegate more first |
| Tombstoned (double-sign) | Stops: permanent. Create a new validator with a new consensus key |

The manual command is:

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd tx slashing unjail \
  --from <key-name> --keyring-backend test --home /root/.steemvm \
  --chain-id SteemVM-Manaslu-81630 --gas auto --gas-adjustment 1.5 \
  --gas-prices 1000000000asteem -y
```

Unjail only after fixing the cause. A node that has just restarted answers "validator still jailed" until it has
committed a block, and an oracle that is hours behind on Steem gets the validator jailed again at the next oracle slash
window. The full rules, and a note on `unjail.sh`'s `SLASH_WINDOW` after the v0.0.9 upgrade, are in
[Slashing and Jailing](./../slashing-and-jailing.md).

## Confirm Your Validator is Running

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd query staking validator <steemvaloper-address>
```

Your validator is active when it shows `status: BOND_STATUS_BONDED` and `jailed: false`. You can also find it on the
explorer at <https://steemvmscan.com>.

:::warning Note
To be in the active set, you need more total stake than the 100th validator (`max_validators` is 100).
:::

## Halting Your Validator

When performing routine maintenance or planning for an upcoming coordinated upgrade, it can be useful to have your
node halt gracefully. Set `halt-height` in `app.toml` (or pass `--halt-height` to `steemvmd start`) to the height at
which you want your node to shut down. The node will shut down with a zero exit code at that height after committing
the block.

For governance software upgrades you don't need this: cosmovisor switches binaries at the upgrade height by itself.
See [Upgrades](./../upgrades).

## Common Problems

### Problem #1: My validator has `voting_power: 0`

Your validator has been jailed. Validators are jailed if they sign fewer than 50 of the last 100 blocks, double-sign,
fall below their `min_self_delegation`, or fail their oracle duty in an x/oracle slash window. Run `./unjail.sh
--check` to see which.

If you were jailed for downtime, first make sure your node is running and has caught up:

```bash
docker compose up -d
curl -s http://localhost:26657/status | grep catching_up
```

Then [unjail your validator](#unjail-validator). Your stake may be lower than before: downtime slashes 1%.

### Problem #2: The node won't start: `invalid config.toml:mempool.type`

Your `config.toml` still has the CometBFT default `type = "flood"`. SteemVM needs `type = "app"`. Run
`./new-validator.sh --fix-config`. See [Mempool](./mempool).

### Problem #3: `wrong Block.Header.AppHash` while syncing

Your `genesis.json` doesn't match the network's, or your node home has stale state from a different genesis. Check
`Instructions/genesis.json` against a live node's `/genesis`, then resync: `./update.sh --resync` (after a
coordinated upgrade) or `./reset.sh`. Both wipe only the chain data, keep every key, and state-sync.

More problems and their fixes are in [Troubleshooting](./../operations/troubleshooting.md).

### Problem #4: The oracle can't reach Steem

Errors such as `invalid character '<'`, `history: Internal Error` or `Bad Cast` mean a Steem node is rate-limiting or
blocking your server. Run `./fix-oracle.sh`. See [Run the oracle client](./../oracle#fixing-a-stuck-oracle).

### Problem #5: My node crashes because of `too many open files`

On a bare-metal node, the default number of files Linux allows a process to open (`1024`) can be too low. Raise it
with `ulimit -n 4096` before starting, or with `LimitNOFILE` in your systemd unit:

```ini
# /etc/systemd/system/steemvmd.service
[Service]
LimitNOFILE=65535
```

See [Automated Upgrades](./../upgrades/automated-upgrades) for a complete systemd unit that runs the node under
cosmovisor.
