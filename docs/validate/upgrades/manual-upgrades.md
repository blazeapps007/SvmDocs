---
sidebar_position: 4
---

# Manual Upgrades

Learn how to upgrade your node by hand, without cosmovisor.

:::tip
SteemVM's Docker Compose setup already runs the node under cosmovisor, and `./update.sh` stages each upgrade for you.
Use this page only if you run `steemvmd` directly, without cosmovisor. See [Automated Upgrades](./automated-upgrades)
for the recommended path.
:::

## Prerequisites

- A `steemvmd` built from source (see [Join Mainnet](./../mainnet#run-from-source)): Go and a C compiler
  (`CGO_ENABLED=1`).
- The upgrade's plan name and height, from the governance proposal. Check the scheduled plan with:

```bash
curl -s https://api.steemvmscan.com/cosmos/upgrade/v1beta1/current_plan
```

## 1. Build the new version ahead of time

Build the release into a separate directory so the binary you run now isn't overwritten:

```bash
cd SteemVirtualMachine-EVM
git fetch origin && git checkout release/<new_version>
GOBIN=$HOME/steemvmd-<new_version> make install
```

:::danger
Build with `make install`. It stamps the fixed release version from the Makefile; `ignite chain build` stamps the
version from git instead and can leave it blank.
:::

Verify the version:

```bash
$HOME/steemvmd-<new_version>/steemvmd version
```

It must print the plan name without the leading `v` (for example `0.0.9` for the plan `v0.0.9`).

:::tip
If you have issues at this step, check that you have the Go version the release's `go.mod` requires installed.
:::

## 2. Wait for the upgrade height

Don't run the new binary before the height: the node would halt with `BINARY UPDATED BEFORE TRIGGER`.

At the upgrade height `x/upgrade` halts the old binary gracefully (this is not a crash). The log shows a message like
`UPGRADE "<name>" NEEDED at height: <height>`. There is no automation here, so watch your node's height as it
approaches and be ready at the halt.

## 3. Swap the binary and restart

Stop the process, replace the binary, and restart with the same `--home` you already use:

```bash
sudo systemctl stop steemvmd
cp $HOME/steemvmd-<new_version>/steemvmd $(which steemvmd)
steemvmd version
sudo systemctl start steemvmd
```

The new binary runs the upgrade handler at the upgrade height and the chain continues once validators holding more
than 2/3 of the voting power have upgraded.

:::danger
**IMPORTANT**

Make sure that every node has a unique `priv_validator_key.json`. **DO NOT** copy the `priv_validator_key.json` from an
old node to multiple new nodes. Running two nodes with the same key will cause you to double sign, which slashes 5%
of the stake and tombstones the validator permanently.
:::

## 4. Upgrade your oracle client

The oracle client is not part of consensus. Move it to the new release's image when the release is published (each
release's oracle works with the chain both before and after its upgrade):

```bash
git checkout release/<new_version>                 # docker-compose.yml carries the new image tags
docker compose --profile go pull oracle-go
docker compose --profile go up -d oracle-go        # or the python / js profile
```

## Data Reset

Upgrades that stay on the same chain never need a data reset. If a node is broken (corrupt data or an app hash
mismatch), resync it with `./reset.sh` (keeps all keys, state-syncs) or `./update.sh --resync`. A release that moves
the network to a new chain is handled by `./reset.sh`, which installs the new genesis and keeps your keys.
