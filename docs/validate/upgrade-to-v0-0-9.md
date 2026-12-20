---
sidebar_position: 3
---

# Upgrade to v0.0.9

:::tip Done
Mainnet (`SteemVM-Manaslu-81630`) upgraded to v0.0.9 at block **595,320**, on 20 December 2026 at 01:39 UTC (07:24
Nepal time). If your node stopped at that block, go to
[If the node halted without v0.0.9](#if-the-node-halted-without-v009). To check a node that switched, see
[After the Height](#5-after-the-height).
:::

v0.0.9 was mainnet's first in-place upgrade, from v0.0.8, the version it was launched on. It ran under cosmovisor at a
height set by governance: no reset, no resync and no new genesis. Sections 1 to 4 are the checklist validators
followed before the height. The background on cosmovisor and `update.sh` is in
[Automated Upgrades](./upgrades/automated-upgrades.md).

## Timeline

| Step | What it does | When |
|---|---|---|
| Governance **proposal #2** | A `MsgUpdateParams` for x/gov: `voting_period` goes from 48 hours to 7 days (`604800s`). Every other governance parameter stays as it is | **Passed** 8 December 2026, 23:49 UTC |
| Governance **proposal #3** | A software upgrade with the plan name `v0.0.9`. It sets the upgrade height | **Passed** 15 December 2026, 23:59 UTC |
| Upgrade height | Every node halts on v0.0.8 and cosmovisor restarts it on v0.0.9 | **595,320**, 20 December 2026, 01:39 UTC (07:24 Nepal time) |

Check the proposals and the scheduled plan at any time:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query gov proposal 2 --home /root/.steemvm
docker exec steemvm-node /root/go/bin/steemvmd query gov proposal 3 --home /root/.steemvm
curl -s https://api.steemvmscan.com/cosmos/upgrade/v1beta1/current_plan
```

`current_plan` returns `{"plan":null}` when no upgrade is scheduled, as now that v0.0.9 has run.

## What Changes for Validators

| Area | Change |
|---|---|
| Bridge duty | A bridge event is scored `bridge_grace_blocks` (100 blocks, about 10 minutes) after it finalizes, against the validators that were bonded when it finalized. An attestation that lands shortly after the 2/3 threshold now counts as a hit. Late payout attestations are recorded too |
| Oracle slashing | Proposal 1's relief ends: `slash_window` goes from 100,800 to 14,400 blocks (about 7 days to about 1 day) and `slash_fraction` from 0.1% to 1%. The miss counts collected before the upgrade are cleared. If governance changes either value before the upgrade, the upgrade leaves both alone |
| Validator identity | `details` is free text. The Steem `owner`/`active`/`posting` public keys are no longer required. The moniker must still be an ACTIVE name link owned by the operator |
| EVM | cosmos/evm v0.7.3 → v0.7.5 (two security releases) and the Osaka hardfork: a gas cap of 16,777,216 per transaction (EIP-7825), the `CLZ` opcode, `MODEXP` bounds and repricing, and `P256VERIFY` at `0x100`. The block gas limit stays unlimited |
| Block proposals | The proposer re-runs the full ante checks on every transaction at the block's own height and time, so an expired transaction is no longer proposed |
| Node hardening | `steemvmd start` runs with an empty keyring, so the node's JSON-RPC can never unlock an account. `allow-insecure-unlock` is off by default, and custom JavaScript tracers are off unless `json-rpc.enable-custom-js-tracers` is set |
| Cosmos SDK | v0.54.4 → v0.54.5. The image is built with Go 1.26.11 |
| Oracle clients | The v0.0.9 Go, Python and JS clients poll Steem every 15 seconds, and also attest deposits that other validators already confirmed if they are less than 24 hours old. They work with the chain both before and after the upgrade |

v0.0.9 doesn't support EIP-712 (Ledger) signing of Cosmos transactions. Sign with a keyring
(`test`, `file` or `os`). MetaMask users reach the bridge and name service through the
[precompiles](/develop/smart-contracts/list-precompiles).

The upgrade block also runs a controlled EVM transaction reversal: test transfers made on purpose from
`0xde3c86e588cc0760b91f33a14d712e494f150795` to five EVM addresses are moved back to it (up to 158.282 STEEM and
50,415,000 SHERPA). It runs only on `SteemVM-Manaslu-81630` and needs nothing from validators. See
[List of Upgrades](./upgrades/list-of-upgrades.md#v009) for the details.

## 1. Stage v0.0.9

Run this in the repository checkout you installed from (`/opt/steemvm` if you used `install.sh`), before the height:

```bash
git fetch origin
git checkout release/v0.0.9
./update.sh --stage v0.0.9
```

:::danger
**Switch branches with `git checkout` first**, then run the new script. Don't run `./update.sh release/v0.0.9` from a
v0.0.8 checkout: v0.0.8's own `update.sh` is an older design. Given the new branch, it finds no `stage-v0.0.9`
service and falls back to resetting and re-syncing your node.
:::

`./update.sh --stage v0.0.9`:

1. pulls `steemblazer/steemvmd:v0.0.9` fresh and checks that its binary reports `0.0.9`;
2. copies the binary into `~/.steemvm/cosmovisor/upgrades/v0.0.9/bin/` through a throwaway container, so the running
   node isn't touched, and checks that it runs in your node's image. It prints the staged binary's sha256;
3. moves your oracle container (go, python or js) to the `v0.0.9` oracle image right away, and checks that it stays
   up for 20 seconds.

Your node keeps running v0.0.8 and keeps its data. Leave the node image in `docker-compose.yml` as shipped: it only
launches cosmovisor.

### Staged v0.0.9 before? Stage again

The v0.0.9 image was rebuilt with Cosmos SDK v0.54.5, Go 1.26.11, the change that drops the Steem keys from
validator details, and the burn address `0x…dEaD`. Every validator must run the same v0.0.9 binary at the upgrade
height, so if you staged v0.0.9 before, run:

```bash
git pull && ./update.sh
```

Every build of v0.0.9 reports the same version, so `update.sh` tells them apart by checksum. It pulls the image
again, compares the binary's sha256 with the staged one and replaces it when they differ. It prints
`replacing a different build (sha256 …)` and `staged`, or `already staged (identical binary)`, then
`sha256 <checksum>`. The current `update.sh` does this on a plain run even before proposal #3 passes, for any slot
staged earlier for a newer version; `--stage v0.0.9` does the same.

### Check the staged binary

```bash
docker exec steemvm-node /root/.steemvm/cosmovisor/upgrades/v0.0.9/bin/steemvmd version --long
docker exec steemvm-node sha256sum /root/.steemvm/cosmovisor/upgrades/v0.0.9/bin/steemvmd
```

It must print `version: 0.0.9` and `cosmos_sdk_version: v0.54.5`, and the checksum must be
`6028bbae80f4c8bd5ba02f51ef860bbe119b4e7483efef1449880fa4336fbb08`. Any other checksum is an earlier build: stage
again.

### Without Docker

On a node that runs `steemvmd` directly under cosmovisor, `update.sh` builds the binary from source instead (it needs
Go and `make`):

```bash
git fetch origin
git checkout release/v0.0.9
./update.sh --bare-metal --stage v0.0.9
```

It builds `v0.0.9` with `make install` into a scratch `GOBIN`, checks that it reports `0.0.9`, and copies it into
`$DAEMON_HOME/cosmovisor/upgrades/v0.0.9/bin`. The binary you run is never overwritten. A source build's checksum
depends on your toolchain, so it won't be `6028bbae…`; `make install` stamps the source commit into the binary
instead. `update.sh` keeps an existing stage only if that commit is the checkout's, and otherwise rebuilds it. It
refuses to build from a checkout with local edits to the Go source. Check it with
`$DAEMON_HOME/cosmovisor/upgrades/v0.0.9/bin/steemvmd version --long`: the `commit:` line must be `3d13f72` or a
later commit of `release/v0.0.9` (`git merge-base --is-ancestor 3d13f72 <commit> && echo ok`). It warns if the running
cosmovisor lacks `DAEMON_RESTART_AFTER_UPGRADE=true` (cosmovisor would switch binaries and then stop) or
`UNSAFE_SKIP_BACKUP=true` (cosmovisor would first copy the whole data directory). Without cosmovisor, it builds the
binary and prints the steps to swap it in at the height. See [Manual Upgrades](./upgrades/manual-upgrades.md).

## 2. Vote

Vote on proposal #2 now, and on proposal #3 once it is up. Delegators who don't vote inherit their validator's vote,
so your vote counts for your delegators' stake too.

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd tx gov vote 2 yes \
  --from <key-name> --keyring-backend test --home /root/.steemvm \
  --chain-id SteemVM-Manaslu-81630 --gas auto --gas-adjustment 1.5 \
  --gas-prices 1000000000asteem -y
```

Replace `<key-name>` with your local key name (the setup scripts name it after your Steem username), and `2` with `3`
for the upgrade proposal. The options are `yes`, `no`, `abstain` and `no_with_veto`. If you set up a
password-protected keyring (`KEYRING=file` or `os`), use that `--keyring-backend` and keep `-it` so you can type the
passphrase.

Check your vote and the running tally:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query gov vote 2 <your-steem1-address> --home /root/.steemvm
docker exec steemvm-node /root/go/bin/steemvmd query gov tally 2 --home /root/.steemvm
```

## 3. Before the Height

- **Keep your oracle healthy.** From the upgrade on, an oracle failure costs 1% of your stake per 1-day window. Check
  its log (`docker compose logs --tail 100 oracle-go`, or `oracle-python` / `oracle-js`), and run `./fix-oracle.sh`
  if it can't reach Steem. See [Troubleshooting](./operations/troubleshooting.md).
- **Keep the node running.** cosmovisor can only switch binaries if the node is running when it reaches the height.
- **Don't change the node image.** Don't run `docker compose pull` or move the node service to the v0.0.9 image
  yourself, and don't pin `STEEMVM_IMAGE` in the repository-root `.env`.
- **Run `./update.sh` again** once proposal #3 has passed. It reads the plan from the chain, confirms that `v0.0.9`
  is staged, and prints how many blocks remain. Running it again is harmless.

## 4. At the Height

At the upgrade height:

1. x/upgrade halts v0.0.8. The log shows `UPGRADE "v0.0.9" NEEDED at height: <height>`.
2. cosmovisor points `cosmovisor/current` at `upgrades/v0.0.9` and restarts the node
   (`DAEMON_RESTART_AFTER_UPGRADE=true`). `UNSAFE_SKIP_BACKUP=true` means it takes no data backup first.
3. v0.0.9 runs the upgrade handler: it restores the oracle slashing parameters (one `oracle_slashing_restore` event),
   reverses the test transfers (one `evm_tx_reversed` event per transfer) and continues.
4. The chain produces the next block once validators holding more than 2/3 of the voting power run v0.0.9.

You don't need to do anything. Your oracle already runs the v0.0.9 client.

## 5. After the Height

Check that your node runs v0.0.9 and follows the chain:

```bash
curl -s http://localhost:26657/abci_info | grep -o '"version":"[^"]*"'    # "version":"0.0.9"
docker exec steemvm-node readlink /root/.steemvm/cosmovisor/current         # .../upgrades/v0.0.9
curl -s http://localhost:26657/status | grep catching_up                     # "catching_up": false
```

If your container was created before the height, `/root/go/bin/steemvmd version` inside it still prints `0.0.8`: that
is the image's own binary, which only launches cosmovisor. cosmovisor runs the binary in `cosmovisor/current`. The
default image in `docker-compose.yml` is now `v0.0.9`; the container moves to it the next time it is recreated.

Then check your validator:

```bash
docker exec steemvm-node /root/go/bin/steemvmd query staking validator <steemvaloper-address> --home /root/.steemvm
```

It must show `status: BOND_STATUS_BONDED` and `jailed: false`. If it was jailed during the switch, run
`./unjail.sh --check`, then `./unjail.sh`. See [Slashing and Jailing](./slashing-and-jailing.md#unjailing).

To see what the upgrade handler did, list the events of the upgrade block:

```bash
curl -s "http://localhost:26657/block_results?height=<upgrade-height>" \
  | grep -o 'oracle_slashing_restore\|evm_tx_reversed' | sort | uniq -c
```

### If the node halted without v0.0.9

A node that reached the height without the staged binary stops and can't start again on v0.0.8. Run, from the
checkout:

```bash
git fetch origin && git checkout release/v0.0.9 && git pull
./update.sh
```

`update.sh` finds the halt (`data/upgrade-info.json`), stages v0.0.9, points cosmovisor at it and restarts the node
once. The node carries on from where it stopped. If it was jailed for downtime, run `./unjail.sh` once it has caught
up. `unjail.sh` doesn't upgrade a node, so run `update.sh` first.

### `BINARY UPDATED BEFORE TRIGGER`

A node that runs v0.0.9 before the height halts with this message. With Docker Compose it can't happen on the shipped
images: from v0.0.9 the entrypoint keeps a node that has chain state on its cosmovisor genesis binary and only stages
the newer one. On a bare-metal node it means the v0.0.8 binary was replaced too early: put v0.0.8 back in
`cosmovisor/genesis/bin` (or wherever your service runs it from) and restart.

## After v0.0.9: Day-to-Day Changes

- The oracle slash window is 14,400 blocks. Windows close at heights that are multiples of 14,400, and a failed
  window costs 1% of the stake. See [Slashing and Jailing](./slashing-and-jailing.md).
- `unjail.sh` picks the slash window itself (`SLASH_WINDOW=auto`): 14,400 blocks once the node reports the v0.0.9
  upgrade as applied, 100,800 before. Update the script with `git pull`; the cron line needs no change.
- New validators no longer need Steem public keys in `details`. `new-validator.sh` and `reset.sh` still write them,
  which is harmless.
- Resyncing a broken node: use `./update.sh --resync`. It reads the version the chain runs from a live node
  (`/abci_info`) and points cosmovisor at that binary before it state-syncs. `./reset.sh` checks the same thing and,
  when the chain runs another version than the node image in `docker-compose.yml`, hands over to
  `./update.sh --resync`. Replaying from genesis needs v0.0.8 up to the upgrade height and v0.0.9 after it, so use
  state sync.
- To burn STEEM, send it to `0x000000000000000000000000000000000000dEaD`; it is burned at the end of the block
  (see [Fees and burn](/protocol/fees-and-burn#burning-steem-yourself)).
