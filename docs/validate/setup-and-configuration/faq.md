---
sidebar_position: 6
---

# Validator FAQ

Check the FAQ for running a validator on SteemVM.

## General Concepts

<details>

<summary><b>What is a validator?</b></summary>

SteemVM is powered by [CometBFT](https://docs.cometbft.com/) consensus, which relies on a set of validators to secure
the network. Validators run a full node and participate in consensus by broadcasting votes which contain
cryptographic signatures signed by their consensus key. Validators commit new blocks in the blockchain and receive
revenue in exchange for their work. They also participate in on-chain governance by voting on proposals. A
validator's voting influence is weighted according to its total stake.

On SteemVM, validators also run the bridge to Steem: through their oracle clients they attest what happens on Steem,
feed prices to the chain, and co-sign the `svm.bank` gateway account.

</details>

<details>

<summary><b>What is "staking"?</b></summary>

SteemVM is a public Proof-of-Stake (PoS) blockchain, meaning that a validator's weight is determined by the amount of
STEEM bonded as collateral. This STEEM can be staked directly by the validator or delegated to it by other STEEM
holders.

The weight (i.e. total stake or voting power) of a validator determines whether or not it is an active validator,
how often it proposes a block, and how much revenue it obtains. Up to 100 validators (`max_validators`) with the most
stake are active. If validators double-sign, are frequently offline, or neglect their oracle duties, they risk their
staked STEEM (including STEEM delegated by users) being "slashed" by the protocol to penalize negligence and
misbehavior.

</details>

<details>

<summary><b>What is a full node?</b></summary>

A full node is a program that fully validates transactions and blocks of a blockchain. It is distinct from a light
client node that only processes block headers and a small subset of transactions. Running a full node requires more
resources than a light client but is necessary in order to be a validator. In practice, running a full node only
implies running a non-compromised and up-to-date version of the software with low network latency and without
downtime.

Of course, it is possible and encouraged for any user to run full nodes even if they do not plan to be validators.

</details>

<details>

<summary><b>What is a delegator?</b></summary>

Delegators are STEEM holders who cannot, or do not want to, run validator operations themselves. Users can delegate
STEEM to a validator and obtain a part of its revenue in exchange (for more detail on how revenue is distributed, see
the [Incentives](#incentives) section below).

Because they share revenue with their validators, delegators also share responsibility. Should a validator misbehave,
each of its delegators will be partially slashed in proportion to their stake. This is why delegators should perform
due diligence on validators before delegating, as well as diversifying by spreading their stake over multiple
validators.

On SteemVM delegators can see exactly who they delegate to: every validator's moniker is a verified Steem account.

</details>

## Becoming a Validator

<details>

<summary><b>How to become a validator?</b></summary>

Any participant who owns a Steem account can become a validator. The candidate links its Steem account to its chain
address through SteemVM's name service, bridges in STEEM for the self-stake, and broadcasts a `create-validator`
transaction with the following information:

- **Validator's PubKey**: the consensus public key (ed25519) of the node, from `steemvmd comet show-validator`.
- **Validator's Address**: the `steemvaloper1…` address of the operator key. The key behind it is used to bond,
  unbond and claim rewards, and is the address the Steem name must be linked to.
- **Validator's name** (the **moniker**): must be the operator's Steem username, ACTIVE-linked to the operator
  address.
- **Validator's details**: until the v0.0.9 upgrade, must carry the Steem account's public keys as
  `owner=STM…;active=STM…;posting=STM…`. From v0.0.9 it is free text.
- **Validator's website, identity, security contact** *(optional)*
- **Initial commission rate**: the commission rate charged to delegators.
- **Maximum commission**: the maximum commission rate which this validator will ever be allowed to charge.
- **Commission change rate**: the maximum daily increase of the validator commission.
- **Minimum self-bond amount**: minimum amount of `asteem` the validator must have self-bonded at all times. If the
  self-bond falls below it, the validator is jailed.
- **Initial self-bond amount**: initial amount of STEEM the validator self-bonds.

The easiest way is the one-command installer or `new-validator.sh`, which do all of it. See
[Join Mainnet](./../mainnet).

Once a validator is created, STEEM holders can delegate to it, adding stake to its pool. The total stake of a
validator is the sum of the STEEM self-bonded by the operator and the STEEM bonded by external delegators.

**Only the top 100 validators by stake are active (bonded) validators.** If a validator's total stake dips below the
top 100, it no longer participates in consensus or earns rewards, enters **unbonding**, and eventually becomes
**unbonded**.

</details>

<details>

<summary><b>Why do I need a Steem account?</b></summary>

SteemVM does not allow anonymous validators. The staking module is wrapped (`app/stakinggate`) so that
`MsgCreateValidator` and `MsgEditValidator` are rejected unless:

- the moniker is a Steem username with an **ACTIVE** name link owned by the operator's address, and
- until the v0.0.9 upgrade, `details` carries that account's `owner`, `active` and `posting` public keys (from
  v0.0.9, `details` is free text).

The rule holds on every route: a direct transaction, interchain accounts, governance proposals, and the EVM
staking precompile at `0x…0800`. Authz can't carry validator creation or edits at all.

To link your account, send at least 0.001 STEEM from it to `svm.bank` on Steem with the memo
`svm-register <your steem1… address>`. Once the validators have attested the transfer, confirm it from that address
with `steemvmd tx steembridge confirm-name <registration-id>` (fee-exempt). Check it with
`steemvmd query steembridge resolve-name <username>`.

</details>

<details>

<summary><b>Which Steem keys do I need?</b></summary>

Only the **active** private key of your Steem account. It pays the 0.001 STEEM name registration and runs your
oracle's `svm.bank` signer. Until the v0.0.9 upgrade height, your account's **public** owner, active and posting
keys also go into your validator's `details`; from v0.0.9 they are no longer required.

Never give the owner key, the posting key or the master password to any SteemVM tool. The oracle client refuses to
start if one of them is configured.

</details>

<details>

<summary><b>Is there a minimum amount of STEEM that must be staked to be an active (bonded) validator?</b></summary>

There is no fixed minimum beyond `min-self-delegation` (the scripts use `1` `asteem`). To be in the active set, a
validator needs more total stake than the 100th validator; with fewer than 100 validators, any bonded stake is enough.

The setup scripts stake 400 STEEM by default, from a 414 STEEM bridge transfer, and leave the rest liquid for fees.

</details>

<details>

<summary><b>Is there a testnet or a faucet?</b></summary>

No. SteemVM has no public testnet and no faucet, and there is no inflation: every STEEM on the chain is bridged in
from Steem by sending it to `svm.bank` with your address as the memo. To experiment, run a local single-node chain.

</details>

## Validator keys and states

<details>

<summary><b>What are the different types of keys?</b></summary>

A SteemVM validator has four keys:

- **Consensus key** (ed25519): used to sign blocks. It lives in `~/.steemvm/config/priv_validator_key.json` and is
  created when the node is initialized. Its public key (`steemvalconspub…`) is the one in `validator.json`.
- **Operator / account key** (`eth_secp256k1`, coin type 60): holds your STEEM, signs staking and governance
  transactions, and is the key your oracle client signs attestations and price votes with. Its `steem1…` and `0x…`
  addresses are two encodings of the same account; the mnemonic works in MetaMask too.
- **Steem active key**: your Steem account's key, used by the `svm.bank` signer in the oracle client.
- **Node key**: the node's p2p identity (`node_key.json`).

The consensus key must be online to sign blocks, so protect it with a [KMS](./../security/tendermint-kms) if you can.
Keep the operator key's mnemonic offline.

</details>

<details>

<summary><b>What are the different states a validator can be in?</b></summary>

After a validator is created with a `create-validator` transaction, it can be in these states:

- `bonded`: the validator is in the active set and participates in consensus. It earns rewards and can be slashed
  for misbehavior.
- `unbonding`: the validator left the active set (it was jailed or fell out of the top 100). It earns nothing. Its
  delegators can still be slashed for faults committed while bonded. Unbonding takes 21 days.
- `unbonded`: the validator is not in the active set and not unbonding.

Delegators have the same states: unbonding their STEEM takes 21 days, during which it earns nothing.

A validator can also be **jailed** (removed from the active set until it sends an unjail) or **tombstoned**
(permanently removed after a double-sign).

</details>

<details>

<summary><b>What is "self-bond"? How can I increase my "self-bond"?</b></summary>

The self-bond is the STEEM the operator delegates to its own validator. To increase it, delegate from the operator
key to your own `steemvaloper1…` address with `steemvmd tx staking delegate`. Running `create-validator` again doesn't
add stake. Delegating doesn't re-check your Steem identity.

</details>

## Responsibilities

<details>

<summary><b>What are the responsibilities of a validator?</b></summary>

- **Run the node.** Keep it online and in sync, on the version the chain runs.
- **Run exactly one oracle client.** It performs three duties: bridge attestations, the price feed, and the
  `svm.bank` signer. See [Run the oracle client](./../oracle).
- **Keep the oracle healthy.** It needs a working Steem RPC, some liquid STEEM for price-feed gas, and Resource
  Credits on your Steem account for signer votes.
- **Upgrade on time.** Stage each coordinated upgrade before its height (`./update.sh`).
- **Vote on governance proposals.** Delegators who don't vote inherit their validator's vote. Watch parameter changes
  to the bridge, such as `bridge_confirmation_threshold`, closely.

</details>

<details>

<summary><b>What is bridge duty?</b></summary>

When something happens on Steem that the chain must act on (a deposit to `svm.bank`, a name registration, a payout
from `svm.bank`), each validator's oracle client submits an attestation. The chain acts once validators holding at
least 2/3 of bonded voting power have attested the **same** facts. Attestations from bonded validators are
fee-exempt (up to 100 per validator per block).

Each finalized event is a bridge-duty opportunity for every validator bonded when it finalized. From v0.0.9 an
attestation counts as a hit if it lands within `bridge_grace_blocks` (100 blocks, about 10 minutes) after the event
finalized.

</details>

<details>

<summary><b>What is price duty?</b></summary>

The `x/oracle/data` module runs a commit-reveal price feed. Each vote period (600 blocks, about an hour) the oracle
client commits a hash of its prices, and reveals them in the next period. The pairs are `STEEM/USD_External` and
`SBD/USD_External` (from CoinMarketCap or CoinGecko), `STEEM/SBD_Internal` and `Price_Feed` (from Steem). Price
votes are **not** fee-exempt; they pay 1 gwei gas.

</details>

<details>

<summary><b>What is the svm.bank signer?</b></summary>

`@svm.bank`, the gateway account on Steem, is a multisig of the validators' Steem accounts, weighted by stake (weights
sum to 10,000, threshold 7,500). Each oracle client's signer approves and executes bridge-out payouts and keeps the
weights equal to stake, using only the validator's Steem active key. See
[The svm.bank multisig](./../svm-bank-multisig).

</details>

<details>

<summary><b>Do validators need to be publicly identified?</b></summary>

Yes. Every SteemVM validator is a verified Steem account: its moniker is the username, ACTIVE-linked to the
validator's operator address. Validators created before v0.0.9 also carry the account's public keys in `details`.
Anyone can read a validator's identity with
`steemvmd query steembridge validator-identity <steemvaloper-address>`.

</details>

<details>

<summary><b>What does staking imply?</b></summary>

Staking STEEM can be thought of as a safety deposit on validation activities. When a validator or a delegator wants
to retrieve part or all of their deposit, they send an unbonding transaction. The STEEM then goes through a 21-day
unbonding period during which it is liable to being slashed for faults committed before the unbonding process
started.

Validators, and by association delegators, receive fee rewards. If a validator misbehaves, a certain portion of its
total stake is slashed. This means that every delegator that bonded STEEM to this validator gets penalized in
proportion to its bond.

</details>

<details>

<summary><b>Can a validator run away with its delegators' STEEM?</b></summary>

No. By delegating to a validator, a user delegates voting power; the delegated STEEM stays in the delegator's
account and only the delegator can unbond it.

Validators as a group are trusted for the bridge: validators holding 2/3 of bonded voting power decide what happened
on Steem, and validators holding 75% of `svm.bank`'s weight (which follows stake) control the gateway's funds. This is
why stake should be spread over many independent validators.

</details>

<details>

<summary><b>How often will a validator be chosen to propose the next block? Does it go up with the quantity of STEEM
staked?</b></summary>

The validator selected to propose the next block is called the proposer. CometBFT selects proposers with a weighted
round-robin in which each validator is chosen in proportion to its voting power. A validator with 10% of the bonded
stake proposes about 10% of the blocks.

</details>

## Slashing and Jailing

<details>

<summary><b>What are the slashing conditions?</b></summary>

**Consensus (x/slashing):**

| Fault | Rule | Penalty |
|---|---|---|
| Downtime | Signed fewer than 50% of the last 100 blocks | 1% slash, jailed for 10 minutes |
| Double-signing | Signed two different blocks at the same height | 5% slash, tombstoned (permanent) |

**Oracle duty (x/oracle):** once per `slash_window`, each validator's price and bridge duties are scored together
(weight 0.5 each; a duty with nothing to do that window is left out). The validator is slashed and jailed if:

- its combined score is below 50% (`below_min_valid`), or
- it hit **none** of an active duty (`price_duty_floor`, `bridge_duty_floor`), however well it did on the other.

| Parameter | From v0.0.9 | Under proposal 1 (until v0.0.9) |
|---|---|---|
| `slash_window` | 14,400 blocks (about 1 day) | 100,800 blocks (about 7 days) |
| `slash_fraction` | 1% | 0.1% |

The v0.0.9 upgrade also clears the miss counts collected before it. All the details are in
[Slashing and Jailing](./../slashing-and-jailing.md).

</details>

<details>

<summary><b>My validator is jailed. How do I unjail it?</b></summary>

Run `./unjail.sh --check` from the repository to see why, and `./unjail.sh` to fix and unjail. It reads the jail type
from the chain and only sends an unjail that can succeed:

- **x/oracle jail**: no lock time. It fixes the oracle (`fix-oracle.sh`), moves its Steem scan cursor up to the head
  (never past an event still waiting for attestations), then unjails.
- **Downtime jail**: waits until `jailed_until`, 10 minutes after the jail.
- **Self-bond too low**: stops; delegate more first.
- **Tombstoned**: stops; no unjail is possible. Create a new validator with a new consensus key.

`./unjail.sh --install-cron` runs it every 10 minutes, unjailing as soon as possible and catching up an oracle that
falls more than an hour behind Steem while bonded. The unjail transaction costs about 0.0002 STEEM.

</details>

<details>

<summary><b>Are there any best practice guides on preventing double-signing?</b></summary>

- Never run two nodes with the same `priv_validator_key.json`, not even briefly while migrating to a new server.
  Stop the old node and make sure it can't restart before starting the new one.
- `./reset.sh` and `./update.sh --resync` keep the consensus key; never copy it to a second machine as a "backup
  node".
- Consider a [CometBFT KMS](./../security/tendermint-kms) with double-sign protection, or a threshold signer such as
  Horcrux.

</details>

## Incentives

<details>

<summary><b>What is the incentive to stake?</b></summary>

Each member of a validator's staking pool earns a share of the fees the chain distributes. There is no inflation on
SteemVM, so rewards come only from fees:

- **Transaction fees**: 50% of every block's transaction fees go to stakers.
- **Bridge fees**: the 0.25% bridge fee on deposits and bridge-outs goes 100% to stakers.

Rewards are distributed to validators in proportion to their voting power, and each validator takes its commission
before passing the rest to its delegators.

</details>

<details>

<summary><b>What is the incentive to run a validator?</b></summary>

Validators earn proportionally more than their delegators because of the commission they charge on their delegators'
rewards.

</details>

<details>

<summary><b>What is a validator's commission?</b></summary>

Revenue received by a validator's pool is split between the validator and its delegators. The validator applies a
commission on the part of the revenue that goes to its delegators. This commission is set as a percentage. Each
validator is free to set its initial commission, maximum daily commission change rate and maximum commission. The
chain's `min_commission_rate` is 0; the validators on mainnet currently charge 10%, the default of the setup scripts.
The validator's commission parameters are public.

</details>

<details>

<summary><b>How are fees distributed?</b></summary>

Every block, before the distribution module runs, the bridge module splits the fees collected:

| Share | Destination |
|---|---|
| 50% of transaction fees | Stakers (validators and delegators, by voting power) |
| 25% of transaction fees | Community pool |
| 25% of transaction fees | Burned (sent to the `steemblackhole` module account, burned every block) |
| 100% of bridge fees | Stakers (from the `bridge_reward` module account) |

The distribution module's `community_tax` is 0, so the stakers' share isn't taxed again.

Validator attestations and name confirmations are fee-exempt; ordinary transactions pay at least the 1 gwei
(`1000000000asteem` per gas) floor.

</details>

<details>

<summary><b>Do validators need to self-bond STEEM?</b></summary>

Yes, at least `min-self-delegation`. In practice validators self-bond a meaningful amount: the setup scripts stake 400
STEEM. A validator's self-bond is skin in the game that delegators can see.

</details>

## Technical Requirements

<details>

<summary><b>What are hardware requirements?</b></summary>

The validators on mainnet run on cloud servers with at least 2 vCPU, 4 GB of RAM and 80 GB of SSD. 4 vCPU and 8 GB
of RAM are recommended. Disk use grows with the chain.

</details>

<details>

<summary><b>What are software requirements?</b></summary>

Linux with Docker and the Docker Compose plugin. The repository's scripts (`install.sh`, `new-validator.sh`,
`update.sh`, `reset.sh`, `unjail.sh`, `fix-oracle.sh`, `update_peers.sh`) cover setup and operations; see the
[Operator Scripts Reference](./../operations/operator-scripts.md). To run without Docker you need Go (1.26.6 or
newer; `go.mod` pins the toolchain `go1.26.11`) and a C compiler to build `steemvmd`, and cosmovisor.

In addition, validators should run monitoring and alerting for their node and oracle; see
[Monitoring](./../operations/monitoring.md).

</details>

<details>

<summary><b>What are bandwidth requirements?</b></summary>

Modest. The node gossips blocks every 6 seconds, and the oracle client polls Steem RPC nodes and a price API. Port
`26656` must be reachable from the internet for p2p.

</details>

<details>

<summary><b>How to handle key management?</b></summary>

- Back up the consensus key and the operator mnemonic offline.
- Keep only the Steem **active** key on the server, in `oracle/.env` (mode 600).
- Consider an HSM that supports ed25519 keys for the consensus key, through a KMS: YubiHSM 2, the Ledger Tendermint
  app, or a threshold signer such as [Horcrux](https://github.com/strangelove-ventures/horcrux).
- The operator account can't sign Cosmos transactions with a Ledger: v0.0.9 doesn't support EIP-712 signing, which
  `steemvmd tx --ledger` relies on. Use a keyring.
- See [Backup and Migration](./../operations/backup-and-migration.md) for what to back up.

</details>

<details>

<summary><b>What are the maintenance requirements?</b></summary>

Validators perform regular software upgrades. Coordinated upgrades are scheduled by governance and run by cosmovisor:
run `./update.sh` any time between the proposal passing and the upgrade height, and the node switches binaries by
itself at the height. See [Upgrades](./../upgrades).

Keep an eye on the oracle client too: Steem RPC nodes come and go, and `./fix-oracle.sh` re-points it at working ones.

</details>

<details>

<summary><b>How can validators protect themselves from Denial-of-Service attacks?</b></summary>

Denial-of-service attacks occur when an attacker sends a flood of internet traffic to an IP address to prevent the
server at the IP address from connecting to the internet.

The shipped `docker-compose.yml` exposes only the p2p port `26656`; RPC, REST, gRPC and EVM JSON-RPC are bound to
`127.0.0.1`. Keep it that way, and serve public endpoints from a separate full node.

One recommended way to mitigate further risks is for validators to carefully structure their network topology in a
so-called sentry node architecture. Validator nodes only connect to full nodes they trust because they operate them
themselves or are run by other validators they know socially. Sentry nodes can be quickly spun up or change their IP
addresses, and because the links to the sentry nodes are in private IP space, an internet-based attack cannot disturb
them directly. This will ensure validator block proposals and votes always make it to the rest of the network.

For more on sentry node architecture, see [Validator Security](./../security#sentry-nodes-ddos-protection) and
[this forum post](https://forum.cosmos.network/t/sentry-node-architecture-overview/454).

</details>
