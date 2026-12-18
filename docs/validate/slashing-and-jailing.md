---
sidebar_position: 6
---

# Slashing and Jailing

A SteemVM validator can be slashed and jailed by two independent engines: the Cosmos SDK's x/slashing module for
consensus faults, and SteemVM's own x/oracle module for missed oracle duty. Slashing burns a fraction of the
validator's **whole** stake, including STEEM delegated by others. Jailing removes the validator from the active set
until it sends an unjail transaction; a jailed validator earns nothing and its oracle client stops working.

## Consensus Faults (x/slashing)

The parameters come from the mainnet genesis:

| Parameter | Value | Meaning |
|---|---|---|
| `signed_blocks_window` | 100 blocks | The window over which signed blocks are counted |
| `min_signed_per_window` | 0.5 | Sign at least 50 of the last 100 blocks |
| `downtime_jail_duration` | 600s | A downtime jail lasts at least 10 minutes |
| `slash_fraction_downtime` | 1% | Slashed for downtime |
| `slash_fraction_double_sign` | 5% | Slashed for double-signing |

| Fault | Penalty | Recovery |
|---|---|---|
| Downtime: fewer than 50 of the last 100 blocks signed | 1% slash, jailed for at least 10 minutes | Fix the node, wait until `jailed_until`, unjail |
| Double-signing: two different votes at the same height | 5% slash, jailed and **tombstoned** | None. A tombstoned validator can never be unjailed |

At about 6 seconds per block, 100 blocks is about 10 minutes, so a node that is down for more than about 5 minutes
can be jailed. Plan maintenance accordingly, and keep the downtime of a restart or an upgrade short.

Double-signing happens when two nodes sign with the same `priv_validator_key.json`. See
[Backup and Migration](./operations/backup-and-migration.md) for how to move a validator without it.

Evidence of a double-sign is accepted for 100,000 blocks or 48 hours (`evidence.max_age_num_blocks` and
`max_age_duration` in the consensus parameters).

## Oracle Duty (x/oracle)

Every bonded validator runs an [oracle client](./oracle.mdx). The x/oracle module keeps one tally per validator, fed
by both duty modules, and judges it once per `slash_window`.

### What is counted

| Duty | Opportunity | Hit |
|---|---|---|
| Price | Every price vote period (600 blocks, about 1 hour) in which the validator is bonded | The validator revealed a vote whose rate is within `reward_band` (2%) of the finalized median for **every** pair that finalized that period |
| Bridge | Every deposit and withdrawal payout that finalizes while the validator is bonded (from v0.0.9, it must also still be bonded when the event is scored) | The validator attested the event, at the latest `bridge_grace_blocks` after it finalized (from v0.0.9) |

Name registrations are not counted: attesting one, or missing one, doesn't change the score.

A price vote that leaves out a pair is a miss for that period, for example when the price API failed for SBD. So is a
vote whose rate is more than 2% from the median, and a prevote that is never revealed.

Up to v0.0.8, a bridge event is scored in the block where it reaches 2/3, so an attestation that arrives after the
threshold is a miss. From v0.0.9 the event is scored `bridge_grace_blocks` (100 blocks, about 10 minutes) later,
against the validators that were bonded when it finalized. A validator that bonds during the grace period isn't charged
for it.

### How a window is judged

At every height that is a multiple of `slash_window`, x/oracle evaluates each validator's tally
(`x/oracle/types/eval.go`), then clears all tallies:

1. A duty with no opportunities in the window is **inactive** and left out. A validator with no active duty isn't
   judged.
2. The combined score is the weighted mean of the active duties' hit rates: `w_price` and `w_bridge` are both 0.5,
   and the weights of the active duties are renormalized.
3. The validator is slashed by `slash_fraction` and jailed if:
    - an active duty's hit rate is at or below `duty_floor` (0): it hit **none** of that duty's opportunities
      (`price_duty_floor` or `bridge_duty_floor`), however well it did on the other duty; or
    - the combined score is below `min_valid_per_window` (50%) (`below_min_valid`).

The duty floor stops a validator from hiding a dead bridge oracle behind perfect price votes, or the other way round.

Each slash emits an `oracle_slash` event with the `validator`, the `reason` and the `score`.

### Parameters

| Parameter | Genesis | Proposal 1 (until v0.0.9) | From v0.0.9 |
|---|---|---|---|
| `slash_window` | 14,400 blocks (about 1 day) | 100,800 blocks (about 7 days) | 14,400 blocks |
| `slash_fraction` | 1% | 0.1% | 1% |
| `min_valid_per_window` | 50% | 50% | 50% |
| `w_price` / `w_bridge` | 0.5 / 0.5 | 0.5 / 0.5 | 0.5 / 0.5 |
| `duty_floor` | 0 | 0 | 0 |
| `bridge_grace_blocks` | 100 | 100 (not applied by v0.0.8) | 100 (applied) |

Governance proposal 1 lowered the penalty for the first weeks of mainnet and promised that the relief would end with
v0.0.9. The v0.0.9 upgrade handler (`x/oracle/keeper/restore_slashing.go`) restores 14,400 blocks and 1% if both
values are still proposal 1's, clears the tallies collected before the upgrade, and emits one
`oracle_slashing_restore` event. If governance changes either value first, the upgrade leaves both alone.

The price-feed parameters (`x/oracle/data`) are `vote_period` 600 blocks, `vote_threshold` 50% of bonded voting power,
`reward_band` 2% and `miss_band` 3%. The bridge needs 2/3 of bonded voting power
(`bridge_confirmation_threshold`).

### Avoiding an oracle slash

- Run exactly one oracle client, and keep it running. See [Run the Oracle Client](./oracle.mdx).
- Give it working Steem RPC nodes. `./fix-oracle.sh` tests every known public node from your server and writes the
  working ones to `oracle/.env`.
- With `ORACLE_PRICE_SOURCE=cmc`, set `ORACLE_CMC_API_KEY`. Without it the client skips the two USD pairs, and
  every price period is a miss.
- Keep some liquid STEEM on the validator account: price votes pay gas, bridge attestations don't.
- Watch the oracle's Steem scan cursor. An oracle that falls behind Steem attests bridge events too late to count.
  See [Monitoring](./operations/monitoring.md).

## Self-Delegation Below the Minimum

A validator whose self-delegation falls below its `min-self-delegation` is jailed. Delegate more from the operator key
first, then unjail. The setup scripts use a `min-self-delegation` of `1` (one `asteem`).

## Unjailing

Check why a validator is jailed and whether it can be unjailed now:

```bash
git pull
./unjail.sh --check
```

`unjail.sh` reads the jail type from the chain, not from guesses, and sends an unjail only when it can succeed, so no
fee is wasted:

| Jail type | What `unjail.sh` does |
|---|---|
| x/oracle (`bridge_duty_floor`, `price_duty_floor`, `below_min_valid`) | No lock time. It fixes the oracle, catches its Steem scan cursor up, then unjails |
| Downtime (missed blocks) | Waits until `jailed_until` (10 minutes after the jail). The cron unjails then |
| Self-delegation below `min_self_delegation` | Stops: delegate more first |
| Tombstoned (double-sign) | Stops: permanent. Create a new validator with a new consensus key |

Before it unjails, it checks that:

- **the node** is synced and committing blocks. A node that has just restarted answers "validator still jailed"
  until it commits its next block. If the local node keeps answering that, the script sends the unjail through
  `https://rpc.steemvmscan.com`;
- **the oracle** is healthy, configured (validator key, price API key) and signs for this validator. It runs
  `./fix-oracle.sh` first;
- **the oracle's scan cursor** is near the Steem head. A jailed validator's oracle stops scanning, so after an unjail
  it would resume hours or days behind and be jailed again at the next window. The script moves the cursor up, but
  never past a bridge event that is still waiting for attestations, and restarts the oracle;
- **the slash window** isn't about to close (at least `MIN_WINDOW_LEFT`, default 1,200 blocks, must remain), and the
  validator account can pay the fee (about 0.0002 STEEM).

Then unjail:

```bash
./unjail.sh                  # check, fix and unjail now if possible
./unjail.sh --install-cron   # every 10 minutes: unjail as soon as possible, keep the oracle caught up
./unjail.sh --remove-cron    # remove the cron entry
```

The cron runs `./unjail.sh --cron` (no prompts, no waiting) and logs to `unjail.log` in the checkout. While the
validator is bonded it also catches up an oracle that falls more than about an hour (1,200 Steem blocks) behind.
The cron can sign only with the `test` keyring that `new-validator.sh` sets up.

Other options: `--restart-node` restarts the node even if it looks healthy, `--no-wait` doesn't wait for
`jailed_until`, and `VALIDATOR_KEY=<key-name>`, `KEYRING=test|file|os` and `ORACLE_CLIENT=go|python|js` override
what it detects. Exit code 2 means the validator can't be unjailed by the script (tombstoned, or self-bond too low).

:::note
`unjail.sh` works out by itself when the current x/oracle window closes (`SLASH_WINDOW=auto`, the default): it uses
14,400 blocks once the node reports the v0.0.9 upgrade as applied, and 100,800 before. Update the script with
`git pull`. If you set `SLASH_WINDOW` in your crontab, remove it.
:::

The manual command is:

```bash
docker exec -it steemvm-node /root/go/bin/steemvmd tx slashing unjail \
  --from <key-name> --keyring-backend test --home /root/.steemvm \
  --chain-id SteemVM-Manaslu-81630 --gas auto --gas-adjustment 1.5 \
  --gas-prices 1000000000asteem -y
```

Unjail only after fixing the cause, or the next window jails the validator again.

## Checking a Validator

```bash
# bonded? jailed? tokens?
docker exec steemvm-node /root/go/bin/steemvmd query staking validator <steemvaloper-address>

# missed blocks, jailed_until, tombstoned
docker exec steemvm-node /root/go/bin/steemvmd query slashing signing-info \
  "$(docker exec steemvm-node /root/go/bin/steemvmd comet show-validator --home /root/.steemvm)"

# the price votes the chain has for this period (validator = your steem1… account address)
docker exec steemvm-node /root/go/bin/steemvmd query oracledata aggregate-vote <steem1-address>
```

x/oracle has no query for the running tally. Its slashes show up as `oracle_slash` events, which you can find with
the explorer at <https://steemvmscan.com> or in the block results of a window-closing height:

```bash
curl -s "http://localhost:26657/block_results?height=<multiple-of-slash-window>" | grep -c oracle_slash
```
