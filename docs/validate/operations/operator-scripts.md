---
sidebar_position: 1
---

# Operator Scripts Reference

The [chain repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM) ships shell scripts for every
routine operator task. Run them from the repository root (`/opt/steemvm` if you used `install.sh`), on the server
that runs the node. They need `bash`, Docker with the Compose plugin, and (most of them) `curl` and `jq`.

Before running a script, update the checkout so you get the current release's version of it:

```bash
git pull
```

| Script | Use it to |
|---|---|
| [`install.sh`](#installsh) | Set up a validator on a fresh Ubuntu or Debian server with one command |
| [`new-validator.sh`](#new-validatorsh) | Set up a node and validator interactively, from a checkout |
| [`reset.sh`](#resetsh) | Wipe chain data and state-sync, keeping every key; move to a new chain; finish a stopped setup |
| [`update.sh`](#updatesh) | Stage upgrades for cosmovisor, recover a node halted at an upgrade height, move the oracle to a new release, resync a broken node |
| [`update_peers.sh`](#update_peerssh) | Rebuild `persistent_peers` from the live network |
| [`fix-oracle.sh`](#fix-oraclesh) | Re-point a stuck oracle at working Steem nodes and restart it |
| [`unjail.sh`](#unjailsh) | Find out why a validator is jailed, fix the oracle and unjail |
| [`unpin_images.sh`](#unpin_imagessh) | Comment out image pins in the repository-root `.env` |

The scripts assume the Docker Compose layout: the node container `steemvm-node`, the binary
`/root/go/bin/steemvmd` and the node home `/root/.steemvm` inside it, bind-mounted from `~/.steemvm` on the host
(`STEEMVM_HOME`). Most of them accept `COMPOSE`, `CONTAINER`, `BIN`, `HOME_DIR` and `STEEMVM_HOME` in the
environment to override that. `launch-genesis.sh` in the same directory created mainnet's genesis; it isn't an
operator script.

## `install.sh`

One-command validator setup on a fresh server:

```bash
curl -fsSL https://raw.githubusercontent.com/blazeapps007/SteemVirtualMachine-EVM/release/v0.0.9/install.sh | sudo bash
```

It must run as root, in an interactive terminal (SSH or a cloud console), on a system with `apt-get`. It:

1. asks for your Steem username (checked against `https://api.steemit.com`) and your Steem **active** private key
   (format-checked: 51 base58 characters starting with `5`);
2. installs `ca-certificates`, `curl`, `git`, `jq`, and Docker with the Compose plugin (from `get.docker.com`) if it
   is missing;
3. warns if the server has less than about 3.5 GB of RAM or less than 40 GB of free disk;
4. if `ufw` is active, allows OpenSSH and `26656/tcp`;
5. clones the repository to `/opt/steemvm` (branch `release/v0.0.9`), or updates an existing clone there;
6. runs `new-validator.sh` with your answers, CoinGecko as the price source, `https://rpc.steemvmscan.com` as the
   state-sync source, and the key passed in the environment, never on a command line.

It refuses to run if `/root/.steemvm/config/priv_validator_key.json` already exists. To finish a setup that stopped
part-way, run `cd /opt/steemvm && ./reset.sh --rejoin-only`.

| Environment | Default | Meaning |
|---|---|---|
| `STEEMVM_REPO` | the GitHub repository | Repository to clone |
| `STEEMVM_REF` | `release/v0.0.9` | Branch or tag |
| `STEEMVM_DIR` | `/opt/steemvm` | Where to clone |
| `STEEM_RPC` | `https://api.steemit.com` | Steem node for the account check |
| `PRICE_SOURCE` | `coingecko` | Passed to `new-validator.sh` |
| `SEED_RPC` | `https://rpc.steemvmscan.com` | Passed to `new-validator.sh` |

Anything else `new-validator.sh` accepts (`STAKE_AMOUNT`, `ORACLE_PROFILE`, ...) is passed through.

## `new-validator.sh`

Interactive setup of a brand-new node and validator. See [Join Mainnet](../mainnet.mdx#guided-setup-new-validatorsh)
for the step-by-step flow.

```bash
./new-validator.sh                 # full setup
./new-validator.sh --fix-config    # patch known stale config values and restart the node
./new-validator.sh --cleanup       # remove generated files and `docker compose down`
./new-validator.sh --cleanup-full  # --cleanup, plus wipe the node home and volumes (irreversible)
```

Before it starts the node, it checks that the node image is the version the chain runs, and that a snapshot from after
that version's upgrade height exists (one is taken every 1,000 blocks). If not, it stops and tells you what to do.

- `--fix-config` patches `[mempool] type = "flood"` to `"app"` in `Instructions/config.toml` and the node home's
  `config.toml`, touching nothing else, and restarts the node. It never touches keys, `validator.json` or the
  mnemonic.
- `--cleanup` deletes `validator.json`, `validator-address.txt`, `validator-mnemonic.txt`, `oracle/.env` and
  `Instructions/{config,app}.toml`, and stops the containers. It asks you to type `YES`. `--cleanup-full` also wipes
  `STEEMVM_HOME` (keys and chain data) and the Docker volumes.

It always creates a **new** key and validator. If the node home already holds a node identity, it offers to wipe it.
Don't re-run it to finish a setup that stopped after the node synced: use `./reset.sh --rejoin-only`.

| Environment | Default | Meaning |
|---|---|---|
| `STAKE_AMOUNT` | `400000000000000000000asteem` | Self-stake (400 STEEM). It stakes less if needed so that 1 STEEM stays liquid |
| `BRIDGE_STEEM` | stake + 14 (414) | Whole STEEM it offers to bridge in from your Steem account |
| `COMMISSION_RATE` / `COMMISSION_MAX_RATE` / `COMMISSION_MAX_CHANGE_RATE` | `0.10` / `0.20` / `0.01` | Commission settings |
| `MIN_SELF_DELEGATION` | `1` | In `asteem` |
| `GAS_PRICES` | `1000000000asteem` | Gas price for its transactions |
| `KEYRING` | `test` | `file` or `os` for a password-protected keyring |
| `ORACLE_PROFILE` | `go` | Oracle client to start: `go`, `python` or `js` |
| `START_TIMEOUT` / `NAME_TIMEOUT` / `FUND_TIMEOUT` | `1800` each | Seconds to wait for sync, the name registration and the stake |
| `STEEMVM_HOME` | `~/.steemvm` | Node home on the host; must match `docker-compose.yml`'s bind mount |
| `STEEM_USERNAME`, `ORACLE_STEEM_ACTIVE_WIF`, `PRICE_SOURCE` (`cmc` or `coingecko`), `CMC_KEY`, `COINGECKO_KEY`, `SEED_RPC` | none | Preset answers that skip their prompts (`install.sh` uses them) |

Files it writes in the repository root: `validator.json`, `validator-address.txt`, `validator-mnemonic.txt`
(mode 600, the account's recovery phrase) and `oracle/.env` (mode 600).

## `reset.sh`

Wipes the node's chain data and state-syncs it, keeping every key: `priv_validator_key.json`, `node_key.json`, the
keyring and `oracle/.env`. It detects two cases:

- **Same chain** (the node home's genesis has the checkout's chain ID and genesis time): wipe `data/`, state-sync,
  restart. The validator keeps its identity; nothing is re-registered or re-staked.
- **New chain** (the checkout's `Instructions/genesis.json` has another chain ID or genesis time): additionally
  installs the new genesis (checked against the network's), the chain ID and EVM chain ID, drops the old chain's
  peers and cosmovisor upgrade slots, then rejoins as a validator with the same keys: name registration,
  `confirm-name`, waiting for the stake, `create-validator`.

Either way it restarts the oracle that was running on its published image, with the same `oracle/.env` and
`oracle-data` volume. It lists what it will do and asks you to type `YES`.

```bash
./reset.sh                          # wipe chain data, state-sync, restart
./reset.sh --rejoin-only            # no reset: finish registration, stake and create-validator, start the oracle
./reset.sh --no-rejoin              # move to a new chain as a plain full node (no validator, no Steem key)
./reset.sh --no-statesync           # replay from genesis instead (see below)
./reset.sh --drop-addrbook          # also wipe config/addrbook.json (always done on a new chain)
./reset.sh --seed-rpc <url>         # CometBFT RPC of a synced node, for the trust anchor and peer
```

`--no-statesync` replays from genesis, which only works while the chain has had no coordinated upgrade. Mainnet has
had one, so don't use it there. It is automatic on a chain younger than 1,500 blocks.

`reset.sh` points cosmovisor at the node image's own binary (the one `docker-compose.yml` names). After a coordinated
upgrade, use `./update.sh --resync` for a broken node instead: it picks the binary the chain runs.

Environment overrides: `SEED_RPC` (default `https://rpc.steemvmscan.com`), `START_TIMEOUT`, `KEYRING`,
`VALIDATOR_KEY`, `STEEM_USERNAME`, `STEEM_RPC`, `STAKE_AMOUNT`, `GAS_PRICES`, the `COMMISSION_*` values,
`MIN_SELF_DELEGATION`, `ORACLE_PROFILE`, `NAME_TIMEOUT` (default `1800`) and `FUND_TIMEOUT` (default `3600`).

## `update.sh`

Keeps the node on the network's software, the cosmovisor way. A plain run never resets and never re-syncs.

```bash
./update.sh                       # pull this checkout, stage what the chain has scheduled
./update.sh release/vX.Y.Z        # check out a release branch or tag first
./update.sh --stage vX.Y.Z        # stage a version before its proposal has passed
./update.sh --resync              # ONLY for a broken node: wipe chain data and state-sync
./update.sh --resync --yes        # the same, without the RESYNC prompt
./update.sh --bare-metal          # a node that runs steemvmd directly on the host
./update.sh --docker              # force the Docker mode
./update.sh --help
```

What a plain run does:

1. pulls the checkout (scripts, `docker-compose.yml`, docs). With local changes to tracked files it doesn't pull,
   and it refuses to check out another branch;
2. reads the scheduled upgrade plan from the node and stages that version: it pulls `steemblazer/steemvmd:<plan>`,
   checks the binary's version, copies it into `cosmovisor/upgrades/<plan>/bin` through a throwaway container, and
   checks that it runs in the node's image. It prints the staged sha256 and how many blocks remain. Every build of a
   release reports the same version, so an existing stage is kept only if its sha256 matches the published image;
   otherwise it is replaced (`replacing a different build`). A slot staged earlier for a newer version than the
   running one (`--stage`) is re-checked the same way, even before the chain has a plan;
3. if the node halted at an upgrade height without the binary (`data/upgrade-info.json`), stages it, points
   cosmovisor at it and restarts the node once;
4. moves the oracle container (go, python or js) to this release's image right away and checks that it stays up for
   20 seconds. If it doesn't, it prints the last log lines. It never starts an oracle you stopped yourself; to update
   and start a stopped one, run `ORACLE_PROFILE=<go|python|js> ./update.sh`. If the image can't be pulled, it builds
   the oracle from the checkout;
5. refreshes the node image only when it is a rebuild of the version the node already runs.

It also warns if the node container lacks `DAEMON_RESTART_AFTER_UPGRADE=true` or `UNSAFE_SKIP_BACKUP=true`, or if
cosmovisor runs a build of its version that isn't the published one (after an app hash mismatch, that node needs
`--resync`), and comments out image pins in the repository-root `.env`. If the release moves the network to a new
chain, it hands over to `reset.sh`.

`--resync` is for corrupt data, an app hash mismatch, or a node too far behind to catch up from peers. A node that
was simply stopped, even for days, catches up by itself. It finds a state-sync trust anchor (from
`https://rpc.steemvmscan.com:443` and the standing validator IPs), reads the version the chain runs, asks you to type
`RESYNC`, stops the node and the oracle, wipes chain data (keys and config are kept), points cosmovisor at the binary
the chain runs, refreshes `persistent_peers` (`update_peers.sh`), state-syncs, restarts the node once so the EVM
indexer starts at the synced height, and unjails if needed. `--reset` is the old name. `--resync` is Docker only.

**Bare metal** (`--bare-metal`, detected when cosmovisor or `steemvmd` runs directly on the host): the same steps,
except that it builds the version from source (`make install` of the tag `vX.Y.Z` or the branch `release/vX.Y.Z`)
into a scratch directory and copies it into `$DAEMON_HOME/cosmovisor/upgrades/vX.Y.Z/bin`. An existing stage is kept
only if the commit `make install` stamped into it (`steemvmd version --long`) is the source commit; otherwise it is
rebuilt. It refuses to build from a checkout with local edits to the Go source. Without cosmovisor it builds the
binary and prints how to swap it in at the height. It needs `go` and `make`.

Environment overrides: `STEEMVM_IMAGE_REPO`, `CHAIN_ID`, `KEYRING`, `GAS_PRICES`, `VALIDATOR_KEY`,
`ORACLE_PROFILE`, `DAEMON_HOME` (bare metal), and for `--resync`: `NODE_IPS`, `STATESYNC_RPCS`, `P2P_PORT`,
`RPC_PORT`, `START_TIMEOUT`.

:::warning
Coming from v0.0.8, check out the new branch with git **before** running `update.sh`. v0.0.8's own `update.sh`,
given a branch, resets and re-syncs the node. See [Upgrade to v0.0.9](../upgrade-to-v0-0-9.md).
:::

## `update_peers.sh`

Rebuilds `persistent_peers` from the network's live node list:

```bash
./update_peers.sh --restart       # patch config.toml and restart the node
./update_peers.sh                 # patch only; restart later with: docker compose restart steemvm
```

The node container also runs it on every start (`docker compose up -d`, `docker restart`), so the list stays current. That
adds about 10 seconds. If it fails or takes over 40 seconds, the node starts with the list it has. Two ways to keep your
own list:

- set `UPDATE_PEERS=0` in the repository-root `.env`;
- set `pex = false` in `config.toml`, as for a validator behind sentry nodes.

A node on another chain than `SteemVM-Manaslu-81630` is left alone.

This needs the `steemblazer/steemvmd:v0.0.9` image published on 20 December 2026 or later. The tag didn't change, so
fetch it once with `--pull always`. This restarts the node and the oracle (`go`, `python` or `js`):

```bash
git pull && docker compose --profile go up -d --pull always
```

It contains the same `steemvmd` binary as before, so it makes no difference to consensus.

Candidates come from `https://rpc.steemvmscan.com` (its own node from `/status` and its connected peers from
`/net_info`), the peers your own node is connected to, and a standing list of validator IPs and node IDs. If the public
RPC is down, the peers already in `config.toml` are candidates too. A candidate is kept only if its p2p port answers
from your server (three tries), so a node behind NAT is left out. It skips your own node (by node ID, read from
`node_key.json` while the node is stopped, and by public IP, which it looks up with `https://api.ipify.org`), private
addresses and duplicates. It patches the node home's `config.toml` and the
`Instructions/config.toml` copy.

| Environment | Default | Meaning |
|---|---|---|
| `PEERS_RPC` | `https://rpc.steemvmscan.com` | Public RPC that lists the network; empty uses the standing list only |
| `NODE_IPS` / `KNOWN_PEERS` | the standing validator list | Extra candidates |
| `EXCLUDE_IPS` | none | IPs never to add |
| `SELF_IP` | detected | Your public IP |
| `P2P_PORT` / `RPC_PORT` | `26656` / `26657` | Ports |
| `LOCAL_RPC` | `http://127.0.0.1:26657` | This node's RPC |

## `fix-oracle.sh`

Gets an oracle attesting again after Steem RPC failures (`invalid character '<'`, `history: Internal Error`,
`Bad Cast`, `oracle exited … ORACLE_START_BLOCK`):

```bash
./fix-oracle.sh                   # fix and restart the oracle
./fix-oracle.sh --dry-run         # test the nodes and show the oracle/.env change; change nothing
./fix-oracle.sh --no-pull         # don't pull the image
./fix-oracle.sh --client go       # the client, if it can't be detected (go, python or js)
```

1. It finds the oracle client you run from the `steemvm-oracle-*` container.
2. It tests every known public Steem node from your server (your IP may be blocked by some) and rewrites
   `ORACLE_STEEM_RPCS` in `oracle/.env` to all that answer: nodes that serve account history first, your own
   non-public nodes before all of them. `ORACLE_STEEM_RPC` is replaced only if it doesn't answer. `oracle/.env` is
   backed up first, no other line changes, and no secret is printed.
3. It pulls the image (same tag) and recreates only the oracle container. The node isn't touched.
4. It watches the oracle's log for a minute and reports.

The oracle keeps its Steem scan cursor in the `oracle-data` volume, so it resumes where it stopped and attests what it
missed.

## `unjail.sh`

Finds out why the validator is jailed and unjails only when that can succeed:

```bash
./unjail.sh --check               # report the jail type and when an unjail is possible
./unjail.sh                       # check, fix the oracle, unjail if possible (interactive)
./unjail.sh --install-cron        # run every 10 minutes from cron
./unjail.sh --install-cron '*/5 * * * *'
./unjail.sh --remove-cron
```

See [Slashing and Jailing](../slashing-and-jailing.md#unjailing) for what it checks.

## `unpin_images.sh`

`docker-compose.yml` names each release's images as defaults (`${STEEMVM_IMAGE:-steemblazer/steemvmd:v0.0.9}` and
the three oracle images). A value in the repository-root `.env` overrides them on every later release. This script
comments out such pins (`STEEMVM_IMAGE`, `STEEMVM_STAGE_IMAGE`, `ORACLE_GO_IMAGE`, `ORACLE_PYTHON_IMAGE`,
`ORACLE_JS_IMAGE`) and leaves the rest of `.env` alone:

```bash
./unpin_images.sh --check         # list the pins, change nothing
./unpin_images.sh
```

`new-validator.sh`, `reset.sh` and `update.sh` run it for you. To run another image once, set it on the command line
instead: `STEEMVM_IMAGE=<repo>:<tag> docker compose up -d steemvm`.
