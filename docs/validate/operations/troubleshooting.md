---
sidebar_position: 3
---

# Troubleshooting

Common problems with a SteemVM node, its oracle client and validator creation, and how to fix them. The commands
assume the Docker Compose setup and are run from the repository root.

## Reading Logs

```bash
docker compose logs -f steemvm                 # the node (container steemvm-node)
docker compose logs --tail 200 steemvm         # the last 200 lines
docker compose logs -f oracle-go               # or oracle-python / oracle-js
docker ps --format '{{.Names}}\t{{.Status}}'   # what runs, and for how long
```

A container that keeps restarting shows a short `Up` time in `docker ps`. The node and the oracle services use
`restart: unless-stopped`, so a crash shows up as a restart loop rather than a stopped container.

Useful node log lines:

| Log line | Meaning |
|---|---|
| `finalizing commit of block` / `committed state` with a rising `height` | The node follows the chain |
| `Discovering snapshots`, `Snapshot restored` | State sync is running |
| `UPGRADE "vX.Y.Z" NEEDED at height: <h>` | The chain reached an upgrade height. cosmovisor switches if the binary is staged |
| `BINARY UPDATED BEFORE TRIGGER` | A newer binary ran before the upgrade height |
| `wrong Block.Header.AppHash` | The node's state differs from the network's |

Useful oracle log lines (Go client):

| Log line | Meaning |
|---|---|
| `steem oracle heartbeat` with `last_scanned_block` | The bridge scanner runs. Compare the block with Steem's head |
| `attesting transfer`, `attesting withdrawal payout`, `steem relayer attested transfers` | Attestations sent |
| `submitting price prevote`, `submitting price vote`, `price feeder broadcast` | Price feed working |
| `steem relayer idle: not attesting` / `price feeder idle: not broadcasting` with a `reason` | The duty gate is closed: the validator is jailed, not bonded, or not a validator |
| `svm.bank signer ready`, `svm.bank: published`, `svm.bank: executed` | The `svm.bank` signer works |
| `steem oracle cycle failed`, `price feeder cycle failed`, `oracle exited` | An error; the next words say which |

## Oracle

### Steem RPC errors: `invalid character '<'`, `history: Internal Error`, `Bad Cast`

A Steem node is rate-limiting or blocking your server, or doesn't serve account history. Bridge transfers stop being
attested. Fix:

```bash
git pull && ./fix-oracle.sh        # --dry-run to only show what it would change
```

It tests every known public Steem node from your server, writes the working ones to `ORACLE_STEEM_RPCS` (backing up
`oracle/.env` first), pulls the image and restarts only the oracle. The oracle resumes from its saved cursor and
attests what it missed. See [Operator Scripts](./operator-scripts.md#fix-oraclesh).

### `oracle exited … ORACLE_START_BLOCK`

The oracle couldn't read Steem's current block to resolve `ORACLE_START_BLOCK=latest`. This is the same RPC problem:
run `./fix-oracle.sh`.

### `provide the signing key via ORACLE_PRIVATE_KEY (hex) or ORACLE_MNEMONIC`

`oracle/.env` has no validator key, or the file is missing. The oracle restart-loops harmlessly until you add one.
`new-validator.sh` and `reset.sh` write the file; to write it by hand, see
[Run the Oracle Client](../oracle.mdx#configure-oracleenv).

### `refusing to start: ... is set`

`oracle/.env` contains a Steem owner key, posting key or master password (`ORACLE_STEEM_OWNER_WIF`,
`ORACLE_STEEM_OWNER`, `ORACLE_STEEM_POSTING_WIF`, `ORACLE_STEEM_MASTER_PASSWORD`, `ORACLE_STEEM_PASSWORD`, `OWNER`,
`POSTING` or `MASTER_PASSWORD`). Delete that line: only `ORACLE_STEEM_ACTIVE_WIF` belongs there. If the key was ever
on the server, consider changing it on Steem.

### `ORACLE_STEEM_ACTIVE_WIF ... does not satisfy @... active authority` or `is an OWNER key`

The signer refuses a key that isn't your Steem account's active key, or that is also one of its owner keys. It also
refuses unless the Steem account is your validator's moniker with an ACTIVE name link owned by your operator address.
Put the account's **active** private key in `ORACLE_STEEM_ACTIVE_WIF` and restart the oracle. The signer retries every
30 seconds.

### `steem anchor mismatch`

Your Steem RPC returns a different block ID for the chain's anchor block (`relayer_start_block`, Steem block
111044119 on mainnet) than the chain's `relayer_start_block_id`. The RPC is on another network, or the node has the
wrong genesis. The oracle attests nothing until the IDs match. Run `./fix-oracle.sh`, and check your genesis (below).

### `price feeder: ORACLE_CMC_API_KEY not set`

With `ORACLE_PRICE_SOURCE=cmc` (the client default) and no key, the client skips `STEEM/USD_External` and
`SBD/USD_External`, and every price period counts as a miss. Set `ORACLE_CMC_API_KEY`, or switch to
`ORACLE_PRICE_SOURCE=coingecko` (key optional), then restart the oracle.

### Price votes fail: insufficient funds

Price-feed transactions pay gas (1 gwei per gas, `ORACLE_GAS_PRICES`). Bridge STEEM in or move some to the validator
account. Keep at least 1 STEEM liquid.

### `another signer already holds ...` / `one signer per validator`

Two oracle clients run against the same `oracle-data` volume. Stop all but one:

```bash
docker ps --format '{{.Names}}' | grep steemvm-oracle
docker compose --profile python stop oracle-python    # for example
```

Never run more than one oracle profile per validator.

### `svm_bank_approvals.json is corrupt`

The `svm.bank` signer's write-ahead approval journal can't be read, and the signer stops. Delete the file only after
the signer has been stopped for over an hour (approvals expire after 58 minutes), then restart the oracle.

### The `svm.bank` signer can't publish votes

Each vote is an `account_update2` on your Steem account and costs Resource Credits. Give the account more Steem Power
or wait for RC to regenerate.

### The oracle is far behind Steem

Compare the oracle's cursor with Steem's last irreversible block:

```bash
docker exec steemvm-oracle-go cat /oracle-data/steem_relayer_state.json    # {"last_scanned_block": ...}
curl -s https://api.steemit.com -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"condenser_api.get_dynamic_global_properties","params":[]}' \
  | grep -o '"last_irreversible_block_num":[0-9]*'
```

Steem produces a block every 3 seconds, so 1,200 blocks is about an hour. An oracle that lags attests bridge events
too late to count. The usual causes are a slow or failing Steem RPC (`./fix-oracle.sh`) and a jail (the oracle stops
scanning while jailed). `./unjail.sh` moves the cursor up before it unjails, and its cron catches up a bonded
validator's oracle that falls more than about an hour behind.

## Node

### `invalid config.toml:mempool.type (want 'app', got 'flood')`

The node refuses to start because `config.toml` still has CometBFT's default mempool. Run:

```bash
./new-validator.sh --fix-config
```

See [Mempool](../setup-and-configuration/mempool.md).

### `wrong Block.Header.AppHash` while syncing

Your `genesis.json` doesn't match the network's, or the node home has stale state from another genesis, or the node
ran the wrong binary version for the heights it replayed. Compare your genesis with the network's:

```bash
jq -r '.chain_id, .genesis_time' ~/.steemvm/config/genesis.json
curl -s https://rpc.steemvmscan.com/genesis | jq -r '.result.genesis | .chain_id, .genesis_time'
```

Mainnet's are `SteemVM-Manaslu-81630` and `2026-11-04T23:48:54.195127693Z`, and
[`Instructions/genesis.json`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Instructions/genesis.json)
is the canonical file. Then resync with `./update.sh --resync` (or `./reset.sh` before the first coordinated
upgrade). Both keep every key.

Right after an upgrade height, the usual cause is an earlier build of the new version: every build of a release reports
the same version. A plain `./update.sh` warns when cosmovisor runs a build that isn't the published one, and
`./update.sh --resync` puts the published build in place before it state-syncs.

### The node doesn't catch up

Check that it has peers and a rising height:

```bash
curl -s http://localhost:26657/net_info | grep -o '"n_peers":"[0-9]*"'
curl -s http://localhost:26657/status | grep -E 'latest_block_height|catching_up'
```

With few or no peers, run `./update_peers.sh --restart`. A node that was only stopped catches up by itself once
started; it doesn't need a resync.

### State sync hangs at "Discovering snapshots"

No reachable peer has a snapshot at or before the trust height. Check `persistent_peers` (`./update_peers.sh`), and
fetch a fresh trust height. See [State Sync](../setup-and-configuration/state-sync.md#when-state-sync-cant-work).

### EVM JSON-RPC answers nothing for old blocks after a state sync

The EVM indexer starts while state sync is still running, asks for block 1, which a state-synced node never has, and
stops. Restart the node once after it has synced (`docker compose restart steemvm`). `new-validator.sh` and
`update.sh --resync` do this for you.

### Node halted at an upgrade height

```bash
git pull && ./update.sh
```

It stages the missing binary, points cosmovisor at it and restarts the node. See
[Upgrade to v0.0.9](../upgrade-to-v0-0-9.md#if-the-node-halted-without-v009).

### `too many open files`

On a bare-metal node, raise the file limit: `LimitNOFILE=65535` in the systemd unit, or `ulimit -n 65535` before
starting.

### The disk is full

See [Disk Usage](../setup-and-configuration/disk-usage-configuration.md): pruning, indexing, and Docker log rotation.

## Validator Creation and Identity

### `has no active name-service registration`

The moniker isn't a live linked name. You skipped the name registration, the registration is still
`AWAITING_CONFIRMATION` (run `confirm-name`), or the moniker is misspelled.

```bash
docker exec steemvm-node /root/go/bin/steemvmd query steembridge resolve-name <steem-username>
```

must print your address.

### `registered to a different account than this validator operator`

The name is linked to another address than the key you create the validator with. The `svm-register` memo must
contain this key's address. Register again with the correct address; a newer confirmed link supersedes the old one.

### Rejected because of `Description.details` or a public key (v0.0.8 only)

Until the v0.0.9 upgrade height, `details` must read `owner=STM…;active=STM…;posting=STM…`, with valid Steem
public keys and no `steem=` entry. From v0.0.9 `details` is free text.

### The name registration never appears

Validators attest only Steem's irreversible blocks, so allow a minute or two. Check that you sent at least
`0.001 STEEM` to `svm.bank` with the memo `svm-register` followed by a space and the address. Look it up:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query steembridge name-registrations-by-account <steem-username>
```

A registration that isn't attested and confirmed within `name_pending_timeout_blocks` (50,400 blocks, about 3.5
days) expires; send a new one.

### `confirm-name` fails

It must be signed by the address in the memo, and the registration must be `AWAITING_CONFIRMATION`:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query steembridge awaiting-name-registrations-by-destination <your-address>
```

### `create-validator` fails with insufficient funds

The balance must cover the `amount` plus gas. Bridge in more STEEM.

### The setup script stopped part-way

A registration or funding timeout in `new-validator.sh` or `install.sh`: don't run them again, they would create a
new key. Finish with:

```bash
./reset.sh --rejoin-only
```

## Jailed

Run `./unjail.sh --check` to see why and when an unjail can succeed, then `./unjail.sh`. See
[Slashing and Jailing](../slashing-and-jailing.md#unjailing).

## Getting Help

Collect the node and oracle logs (`docker compose logs --tail 300 steemvm oracle-go > logs.txt`), your node's
`/status`, and the output of the failing command. Remove anything secret before you share them: `oracle/.env`,
mnemonics, private keys and `priv_validator_key.json` must never leave the server. Report security issues privately,
following the [security policy](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/SECURITY.md).
