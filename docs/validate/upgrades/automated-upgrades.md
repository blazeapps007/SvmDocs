---
sidebar_position: 3
---

# Automated Upgrades

SteemVM nodes run under Cosmovisor. This makes low-downtime upgrades smooth: validators don't have to
[manually upgrade](./manual-upgrades) binaries at the upgrade height. Instead, they stage the new binary ahead of time
and Cosmovisor switches to it based on the on-chain software upgrade plan.

>[`cosmovisor`](https://docs.cosmos.network/sdk/v0.53/build/tooling/cosmovisor) is a small process manager
for Cosmos SDK application binaries that monitors the node for a scheduled upgrade.
When the chain reaches the upgrade height and the node halts,
cosmovisor switches from the old binary to the staged one
and restarts the node with the new binary.

SteemVM never lets cosmovisor download binaries (`DAEMON_ALLOW_DOWNLOAD_BINARIES=false`): the new binary is always
staged by the operator, normally with `update.sh`.

## With Docker Compose (recommended)

The `steemvm` service in `docker-compose.yml` already runs the node under cosmovisor (v1.7.3) with:

```yaml
environment:
  DAEMON_HOME: /root/.steemvm
  DAEMON_NAME: steemvmd
  DAEMON_RESTART_AFTER_UPGRADE: "true"
  DAEMON_ALLOW_DOWNLOAD_BINARIES: "false"
  UNSAFE_SKIP_BACKUP: "true"
```

The cosmovisor directory lives in the node home, `~/.steemvm/cosmovisor` on the host:

```shell
cosmovisor/
├── current -> genesis or upgrades/<name>
├── genesis
│   └── bin
│       └── steemvmd      # the version the node started on (v0.0.8 on mainnet)
└── upgrades
    └── v0.0.9
        └── bin
            └── steemvmd  # staged by update.sh
```

### Stage an upgrade with `update.sh`

From the repository root:

```bash
./update.sh                       # pull this checkout, stage what the chain has scheduled
./update.sh release/vX.Y.Z        # check out a release branch first
./update.sh --stage vX.Y.Z        # stage a version before its proposal has passed
```

A plain `./update.sh` never resets or re-syncs. It:

1. pulls the checkout (scripts, `docker-compose.yml`, docs);
2. asks your node whether an upgrade is scheduled. If one is (say `v0.0.9` at height H), it pulls
   `steemblazer/steemvmd:v0.0.9`, checks that the binary reports that version, copies it into
   `cosmovisor/upgrades/v0.0.9/bin` through a throwaway container (the running node isn't touched), checks that it
   runs in your node's image, and prints the staged sha256 and how many blocks remain. Every build of a release
   reports the same version, so a binary staged earlier is replaced when its sha256 differs from the published
   image's. That check also runs before the proposal passes, for a slot you staged with `--stage`;
3. if your node already **halted** at an upgrade height without the binary, stages it, points cosmovisor at it and
   restarts the node once. The node carries on from where it stopped. Unjail afterwards if it was jailed;
4. moves your oracle client (go, python or js) to the release's image straight away. The oracle isn't part of
   consensus, so it doesn't wait for the height, and each release's oracle works with the chain both before and after
   the upgrade. It checks that the oracle stays up for 20 seconds and shows its last log lines if not. It never starts
   an oracle you stopped yourself;
5. refreshes the node image only when that image is a rebuild of the version your node already runs.

Run it any time between the proposal passing and the upgrade height; running it again is harmless. `--stage vX.Y.Z`
lets you stage as soon as a release is announced: cosmovisor only uses it if a plan with exactly that name reaches its
height.

:::danger
Don't switch the node container to a newer image yourself before the upgrade height, and keep
`docker-compose.yml`'s image tags as shipped. Pinning `STEEMVM_IMAGE` or an oracle image in the repo-root `.env`
overrides every later release, so the scripts comment such pins out. From v0.0.9 the image's entrypoint refuses to run
a newer binary early on a node with chain state and only stages it, but older images would run it, and the node would
halt with `BINARY UPDATED BEFORE TRIGGER`.
:::

### Upgrading from v0.0.8 to v0.0.9

v0.0.9 is mainnet's first in-place upgrade. It will be proposed as governance **proposal #3**, which sets the upgrade
height; until then no plan is scheduled. You can stage it now:

```bash
git fetch origin
git checkout release/v0.0.9
./update.sh --stage v0.0.9
```

:::warning
**Switch branches with `git checkout` first**, then run the new script. Don't pass the branch to v0.0.8's own
`./update.sh` (`./update.sh release/v0.0.9`): that older script finds no `stage-v0.0.9` service and falls back to
resetting and re-syncing your node.
:::

Your node keeps running v0.0.8 and switches to v0.0.9 by itself at the height. Your oracle moves to the v0.0.9 client
right away; it works with both versions.

If the release branch gets new commits before the height (a rebuilt image, for example), re-stage it from the same
checkout:

```bash
git pull
./update.sh
```

It replaces the staged binary when its sha256 differs from the published image's (`--stage v0.0.9` does the same).

The full walkthrough, with the vote command, checks before and after the height, and the halted-node recovery, is in
[Upgrade to v0.0.9](../upgrade-to-v0-0-9.md).

### Only for a broken node: `--resync`

`./update.sh --resync` is for corrupt data, an app hash mismatch, or a node too far behind to catch up from peers. A
node that was simply stopped, even for days, catches up by itself once started. `--resync` asks you to type `RESYNC`,
then wipes chain data (keys and config are kept), points cosmovisor at the binary the chain runs today, state-syncs
from <https://rpc.steemvmscan.com>, and unjails if needed. `--reset` is the old name for the same thing.

## Without Docker

### 1. Install Cosmovisor

```bash
go install cosmossdk.io/tools/cosmovisor/cmd/cosmovisor@v1.7.3
```

### 2. Set up Cosmovisor

Set the environment variables cosmovisor needs. We recommend setting these in your `.profile` (and in your systemd
unit, below):

```bash
echo "# Setup Cosmovisor" >> ~/.profile
echo "export DAEMON_NAME=steemvmd" >> ~/.profile
echo "export DAEMON_HOME=$HOME/.steemvm" >> ~/.profile
echo "export DAEMON_RESTART_AFTER_UPGRADE=true" >> ~/.profile
echo "export DAEMON_ALLOW_DOWNLOAD_BINARIES=false" >> ~/.profile
echo "export UNSAFE_SKIP_BACKUP=true" >> ~/.profile
source ~/.profile
```

`UNSAFE_SKIP_BACKUP=true` (the same as the Docker setup) skips cosmovisor's data backup at the upgrade height. Set it
to `false` if you want cosmovisor to back up `data/` before upgrading, at the cost of a longer halt and the disk space.

Point cosmovisor's `genesis/bin` at the binary you run now:

```bash
cosmovisor init "$(which steemvmd)"
```

Check that cosmovisor runs the same version:

```bash
cosmovisor run version
steemvmd version
```

### 3. Start your node

```bash
cosmovisor run start --home $HOME/.steemvm
```

You will need some way to keep the process always running. On Linux, create a service:

```bash
sudo tee /etc/systemd/system/steemvmd.service > /dev/null <<EOF
[Unit]
Description=SteemVM node (cosmovisor)
After=network-online.target

[Service]
User=$USER
ExecStart=$(which cosmovisor) run start --home $HOME/.steemvm
Restart=on-failure
RestartSec=5
LimitNOFILE=65535

Environment="DAEMON_HOME=$HOME/.steemvm"
Environment="DAEMON_NAME=steemvmd"
Environment="DAEMON_RESTART_AFTER_UPGRADE=true"
Environment="DAEMON_ALLOW_DOWNLOAD_BINARIES=false"
Environment="UNSAFE_SKIP_BACKUP=true"

[Install]
WantedBy=multi-user.target
EOF
```

Then update and start the node:

```bash
sudo systemctl daemon-reload
sudo systemctl enable steemvmd
sudo systemctl start steemvmd
```

You can check the status with:

```bash
systemctl status steemvmd
journalctl -u steemvmd -f
```

### 4. Stage each upgrade

Run `./update.sh --bare-metal` from the repository root (it is detected automatically when cosmovisor or steemvmd runs
on the host). It reads the scheduled plan from your node, builds that version from source (`make install` of the tag
`vX.Y.Z` or the `release/vX.Y.Z` branch) into a scratch directory, and copies it into
`$DAEMON_HOME/cosmovisor/upgrades/vX.Y.Z/bin`. The binary you are running is never overwritten.

By hand:

```bash
git fetch origin && git checkout release/vX.Y.Z
make install
steemvmd version      # must print X.Y.Z
mkdir -p "$DAEMON_HOME/cosmovisor/upgrades/vX.Y.Z/bin"
cp "$(go env GOPATH)/bin/steemvmd" "$DAEMON_HOME/cosmovisor/upgrades/vX.Y.Z/bin/steemvmd"
```

:::warning
`make install` overwrites the `steemvmd` in your `GOBIN`. That is fine if cosmovisor runs its own copy in
`cosmovisor/genesis/bin` (as `cosmovisor init` sets up), but don't restart the node with the new binary before the
height. The upgrade slot's name must exactly match the plan name. Build with `make install`, not `ignite chain build`:
only the Makefile stamps the fixed version cosmovisor and the plan name rely on.
:::
