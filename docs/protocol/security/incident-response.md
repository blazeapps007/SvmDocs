---
sidebar_position: 3
---

# Incident Response

When a blockchain is hit by an exploit, a hack or a stolen key, its validators face a hard choice: let the stolen
funds go, or **halt the whole chain** and coordinate a fix. Halting stops every user, every transfer and every app,
often for hours or days.

SteemVM wants a better option, ready before it is ever needed: **validators decide, by consensus, to reverse specific
EVM transactions while the chain keeps running.** This page explains how that works and how SteemVM is testing it.

:::note
SteemVM has not published a bug bounty or a post-exploit reward program.
To report a vulnerability, see [Bugs](../bugs.md).
:::

## How a reversal works

A reversal is a state change that every validator makes in the same block, from the same open-source code:

1. **Decision.** The affected EVM transactions, addresses and amounts are identified, and the reversal is written into
   a new release, in the upgrade handler that runs at the upgrade height.
2. **Governance approval.** The release is proposed as a software-upgrade proposal. It only runs if stakers vote
   for it.
3. **Execution by every validator.** At the upgrade height, cosmovisor switches every node to the new binary, which
   runs the upgrade handler, including the reversal.
4. **Validation by consensus.** The upgrade block is committed only if validators holding more than 2/3 of the voting
   power compute exactly the same result. A node that computes anything else cannot take part in that block.
5. **No chain halt.** The reversal runs inside the normal in-place upgrade
   (see [Migrations](../concepts/migrations.md)).
   Blocks keep coming, and every other account, transfer and contract carries on as usual.
6. **Public record.** Every movement emits an `evm_tx_reversed` event (asset, from, to, amount) that anyone can check.

History is not rewritten: past blocks and transactions stay exactly as they were. The reversal is a new transfer in
the upgrade block. A reversal never happens automatically, and each one needs its own decision by governance and the
validators.

## The v0.0.9 controlled test

Release v0.0.9, SteemVM's first in-place upgrade on mainnet, runs the first EVM transaction reversal as a
**controlled test**. The upgrade will be proposed as governance proposal #3, which sets the upgrade height.

Between SteemVM blocks 123,703 and 268,015, the EVM address `0xde3c86e588cc0760b91f33a14d712e494f150795` sent test
transfers, on purpose, to five EVM addresses. In the upgrade block, v0.0.9 moves what is still at those five addresses
back to `0xde3c86e588cc0760b91f33a14d712e494f150795`, with no signature or approval from the holders: the funds move
because the validators agreed to move them.

| From (EVM address) | Asset | Most it can move |
|---|---|---:|
| `0x958AF6FF5e986257dAAA520beC5C4691Fb176B54` | SHERPA | 50,415,000 |
| `0x958AF6FF5e986257dAAA520beC5C4691Fb176B54` | STEEM | 11.585 |
| `0xDf9e98D33b47eC70378c0964752b58beBdF85D96` | STEEM | 44.664 |
| `0x310DadD6D1342514FaEBA133D7Ed23840b91cA56` | STEEM | 32.191 |
| `0xfe0091fee3EA1d957f781980A0D7197fEef0c81a` | STEEM | 19.843 |
| `0xC8d8c0d8A030419dCfb5b0c6c5F9AE5bBF8E4d61` | STEEM | 49.999 |
| **Total** | | **158.282 STEEM and 50,415,000 SHERPA** |

SHERPA is the ERC-20 token at `0x6103286f7e807a9E582EDB35c503D0ee7851DE58`. The exact amounts, to 18 decimals, are in
[`app/evm_reversal.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/evm_reversal.go),
and the upgrade step that runs it is in
[`app/upgrades.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/upgrades.go).

### The rules it follows

* **EVM address to EVM address only.** Nothing else is touched: no other account, no validator or stake, no bridge
  record, and nothing on Steem or in `svm.bank`.
* **Capped at what was received.** Each address gives back at most what it received from the sending address, less
  anything it sent back and anything it paid in gas. If it holds less, only what it holds is moved.
* **It doesn't follow funds onward.** Funds that went on to other addresses stay where they are.
* **Tokens move through their own contract.** SHERPA is moved by calling the token's own `transfer` function as the
  holder, so the contract's rules and records apply as for any transfer. The upgrade checks that the recipient
  received exactly the expected amount.
* **Nothing is created or destroyed.** STEEM is moved with a bank transfer, so the STEEM supply and the bridge's
  backing on `svm.bank` are unchanged.
* **It can never stop the chain.** Each transfer runs on a branch of the state that is saved only if it succeeds.
  A transfer that can't be made is logged and skipped, and the upgrade carries on.
* **Mainnet only.** It checks the chain ID (`SteemVM-Manaslu-81630`) and does nothing on any other chain.

### How it was rehearsed

Before release, v0.0.9 was rehearsed on a copy of live mainnet state at block 410,427, running the real
v0.0.8 → v0.0.9 upgrade: the reversal moved 50,415,000 SHERPA and 158.282 STEEM back from the five addresses,
the total STEEM supply was unchanged, and six `evm_tx_reversed` events were emitted, each exactly once.
The amounts moved at the real upgrade are whatever the five addresses hold at that block, up to each cap.

### Checking the result

After the upgrade, query the upgrade block's events for `evm_tx_reversed`, for example:

```bash
steemvmd query block-results <upgrade-height> --node https://rpc.steemvmscan.com:443
```

## Security recommendations for dApps

A chain-level reversal is a last resort for incidents that threaten the chain or many users, and it needs governance
approval. It is not a substitute for securing your own contracts. dApps on SteemVM should:

* have their code reviewed or audited before holding significant value,
* build in their own emergency controls (pause functions, time locks, limits on withdrawals),
* keep admin keys in a multisig contract rather than a single EOA, and
* have a plan for contacting the validators and the community quickly if something goes wrong.
