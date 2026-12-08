---
sidebar_position: 2
---

import ProjectValue from '@site/src/components/ProjectValue';

# Bridge STEEM In and Out

This page is the full reference for moving STEEM and SBD between the Steem blockchain and SteemVM: the exact memo
format, how fees are rounded, how long each step can take, which records to query, and every rule a bridge-out must
meet. For a short walkthrough, see [Get STEEM](./index.mdx).

The bridge is implemented by the `steembridge` module (`x/oracle/bridge` in the chain repository). It is
attestation-based: there is no light client. Each bonded validator runs an oracle client that watches the gateway
account on Steem and submits what it sees. An event takes effect once validators holding at least **2/3 of the bonded
stake** (`bridge_confirmation_threshold` = `0.666666666666666667`) have attested the same facts.

| Item | Value |
| --- | --- |
| Gateway account on Steem | `svm.bank` (a constant in the chain code, not a parameter) |
| Assets | STEEM (`asteem` on SteemVM) and SBD (`asbd` on SteemVM) |
| Units | 3 decimals on Steem, 18 on SteemVM: 0.001 STEEM = `10^15` asteem |
| Bridge fee | 0.25% (`bridge_fee_bps` = 25) on deposits and bridge-outs, paid to stakers |
| Confirmation threshold | 2/3 of bonded stake |
| Deposit, withdrawal and name timeouts | 50,400 blocks each (about 3.5 to 4 days at current block times) |
| Minimum / maximum bridge amount | none (`minimum_bridge_amount` and `maximum_bridge_amount` are `0`) |
| Bridge-out memo | at most 256 bytes, valid UTF-8, no control characters |
| Steem anchor | transfers in Steem blocks before `relayer_start_block` 111044119 are never attested |

Read the live parameters with `steemvmd query steembridge params` or
`https://api.steemvmscan.com/steemvm/steembridge/v1/params`. They can be changed by governance.

## Bridge in (deposit)

### 1. Send to `svm.bank` with your address as the memo

From any Steem wallet, transfer STEEM or SBD to `svm.bank`. The memo names the SteemVM account to credit. The chain
parses it in consensus (`DeriveDestination` in `x/oracle/bridge/types/memo.go`), after trimming leading and trailing
whitespace:

| Memo | Credited to |
| --- | --- |
| `0x` followed by 40 hex characters, any case | that EVM address |
| a `steem1…` bech32 account address | that account |
| `svm-deposit` + a space or tab + one of the above | that address |
| anything else (empty, a typo, an exchange tag, `svm-deposit` alone) | nobody: the deposit becomes `UNCLAIMABLE` |

For example:

```text
0x9b379Dfd7d22eA756eA79a19B3336192d64DcD1a
svm-deposit 0x9b379Dfd7d22eA756eA79a19B3336192d64DcD1a
svm-deposit steem1…
```

A `0x…` address and a `steem1…` address are two spellings of the same 20 bytes, so both credit the same account. The
EIP-55 checksum is not checked: a mistyped hex digit still parses, and the coins go to the wrong address. Copy the
address, don't type it.

:::warning
An `UNCLAIMABLE` deposit mints nothing, and the chain has no path to recover it: the STEEM stays in `svm.bank`.
Always test a new memo with a small amount first.
:::

A memo starting with `svm-register` is a [name registration](/develop/smart-contracts/name-service), not a deposit,
when the transfer is in STEEM. SBD transfers are always deposits, whatever the memo says.

You can also deposit to a contract address. The coins are credited through the bank module, so no contract code runs:
`receive()` and `fallback()` are not called and no EVM event is emitted.

### 2. Validators attest

Oracle clients only read irreversible Steem blocks, so attestations start about a minute after your transfer. Each
validator submits a `MsgAttestDeposit` with the transfer's Steem transaction ID, operation index, block, timestamp,
sender, amount, memo and asset. When validators with 2/3 of the bonded stake agree on the same facts, the deposit
resolves in that block:

- valid memo: the gross amount is minted, the net amount is sent to the destination and the fee goes to stakers. The
  status becomes `DEPOSIT_STATUS_MINTED`;
- invalid memo: the status becomes `DEPOSIT_STATUS_UNCLAIMABLE` and nothing is minted.

On mainnet a deposit is usually credited within one to two minutes.

### 3. Fee and amount

The fee is computed in Steem units (millisteem or milli-SBD) and rounded down: `fee = floor(amount × 25 / 10000)`.
Amounts below 0.400 therefore pay no fee.

| Sent on Steem | Fee | Credited on SteemVM | In base units |
| --- | --- | --- | --- |
| 0.001 STEEM | 0.000 | 0.001 STEEM | `1000000000000000` asteem |
| 0.399 STEEM | 0.000 | 0.399 STEEM | `399000000000000000` asteem |
| 1.000 STEEM | 0.002 | 0.998 STEEM | `998000000000000000` asteem |
| 100.000 STEEM | 0.250 | 99.750 STEEM | `99750000000000000000` asteem |
| 1.000 SBD | 0.002 | 0.998 SBD | `998000000000000000` asbd |

### 4. Timeout

A deposit that has not reached the threshold `deposit_timeout_blocks` (50,400) blocks after its record was created is
marked `DEPOSIT_STATUS_EXPIRED`, and its attestations are cleared so the same Steem transfer can be attested afresh.
The reference oracle clients scan Steem forward and do not go back for an expired transfer on their own. If a deposit
of yours expires, ask the validators to re-attest it.

### Check a deposit

Look a deposit up by the Steem transaction ID and the operation's index in that transaction (`0` for a plain
transfer):

```bash
steemvmd query steembridge deposit-by-txid <steem-txid> 0 --node https://rpc.steemvmscan.com:443

curl https://api.steemvmscan.com/steemvm/steembridge/v1/deposit_by_txid/<steem-txid>/0
```

The record holds the status, the `derived_destination`, the validator confirmations and, once minted, `minted_at`
(the SteemVM height). Other queries:

| Query | CLI | REST (`https://api.steemvmscan.com`) |
| --- | --- | --- |
| a deposit by ID | `get-deposit <id>` | `/steemvm/steembridge/v1/deposit/{id}` |
| all deposits | `list-deposit` | `/steemvm/steembridge/v1/deposit` |
| pending deposits | `pending-deposits` | `/steemvm/steembridge/v1/pending_deposits` |
| minted deposits | `minted-deposits` | `/steemvm/steembridge/v1/minted_deposits` |
| bridge totals | `bridge-statistics` | `/steemvm/steembridge/v1/bridge_statistics` |

CLI queries are `steemvmd query steembridge …`. A dApp can also watch for the Cosmos event `deposit_minted`
(attributes `deposit_id`, `destination`, `amount`, `asset`) on the CometBFT WebSocket, for example with the query
`tm.event='Tx' AND deposit_minted.destination='steem1…'` (see [CometBFT RPC](/develop/api/tendermint-rpc)).

## Bridge out (withdrawal)

A bridge-out burns STEEM or SBD on SteemVM and records a `Withdrawal`. The validators then pay it from `svm.bank` on
Steem and attest the payout.

### From MetaMask, ethers.js, viem or a contract (STEEM only)

Call `bridgeOut(string destinationSteemAccount, uint256 amountAsteem, string memo)` on the `steembridge` precompile at
`0x0000000000000000000000000000000000000900`. It burns from `msg.sender`. See the
[steembridge precompile](/develop/smart-contracts/precompiles/steembridge) for the full reference.

```js
// ethers v6
import { ethers } from "ethers";

const provider = new ethers.BrowserProvider(window.ethereum);
const signer = await provider.getSigner();
const bridge = new ethers.Contract(
  "0x0000000000000000000000000000000000000900",
  [
    "function bridgeOut(string destinationSteemAccount, uint256 amountAsteem, string memo) returns (bool)",
    "event BridgeOutRequested(address indexed sender, string destinationSteemAccount, uint256 amountAsteem, string memo, uint64 withdrawalId)",
  ],
  signer,
);

// 12.345 STEEM to @alice, with a memo
const tx = await bridge.bridgeOut("alice", ethers.parseEther("12.345"), "invoice 42");
const receipt = await tx.wait();
const event = receipt.logs.map((l) => bridge.interface.parseLog(l)).find((e) => e?.name === "BridgeOutRequested");
console.log("withdrawal id", event.args.withdrawalId);
```

```bash
# Foundry: 1 STEEM to @alice, empty memo
cast send 0x0000000000000000000000000000000000000900 \
  "bridgeOut(string,uint256,string)" alice 1000000000000000000 "" \
  --rpc-url https://evm.steemvmscan.com --private-key $PRIVATE_KEY
```

A `bridgeOut` call has used about 89,000 to 94,000 gas on mainnet.

### From the CLI (STEEM or SBD)

```bash
steemvmd tx steembridge bridge-out <steem-account> <amount> "<memo>" BRIDGE_ASSET_STEEM \
  --from <key> --chain-id SteemVM-Manaslu-81630 --node https://rpc.steemvmscan.com:443 \
  --gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem
```

- `<amount>` is in the asset's base unit: `asteem` with `BRIDGE_ASSET_STEEM`, `asbd` with `BRIDGE_ASSET_SBD`. The
  positional argument is called `amount-asteem` in the help text for historical reasons.
- The transaction fee is always paid in STEEM, so an account bridging SBD out also needs some STEEM.
- `bridge-out` is never fee-exempt.
- The same mnemonic gives the same account in MetaMask and in `steemvmd` (coin type 60). Restore it with
  `steemvmd keys add <key> --recover`; `eth_secp256k1` is the default key type.

There is no EVM method for SBD: a contract cannot bridge SBD out itself.

### Rules

The checks run in the message handler, so they apply to both the precompile and the CLI. A failing call reverts (EVM)
or returns the error (Cosmos):

| Rule | Error (code in the `steembridge` codespace) |
| --- | --- |
| Bridge-outs are enabled (`bridge_out_enabled`) | `bridge out is disabled` (1102) |
| Destination is a valid Steem account name: 3 to 16 characters, lowercase letters, digits, `-`, and `.`-separated segments that each start with a letter | `invalid steem account name` (1108) |
| Destination is not `svm.bank` | `cannot bridge out to the gateway account` (1108) |
| Memo is at most 256 bytes, valid UTF-8, with no control characters (an empty memo is fine) | `invalid request` (18, SDK codespace) |
| Amount is positive and a whole number of millisteem, a multiple of `10^15` | `invalid amount` (1109) |
| Amount is at least `minimum_bridge_amount` (currently no minimum) | `invalid amount` (1109) |
| Total bridged out of the asset, plus this net amount, does not exceed the total bridged in | `bridge-out would exceed what was bridged in` (1125) |
| The account holds the amount | `insufficient funds` (5, SDK codespace) |

The chain does not check that the destination account exists on Steem. Bridging to `null` is allowed and is a
provable burn, because Steem destroys transfers to `@null`. For STEEM, "bridged in" includes the 414 STEEM genesis
allocation that was funded on Steem before launch.

### Fee and amount

The fee is taken from the amount you burn, rounded down to whole millisteem, and the rest is paid on Steem. Burning
`1000000000000000000` asteem (1.000 STEEM) records a withdrawal with `amount_millisteem` 998 and `fee_millisteem` 2:
the recipient receives 0.998 STEEM. The `BridgeOutRequested` event carries the gross amount you burned.

### How the payout happens

1. The burn creates a `Withdrawal` in status `WITHDRAWAL_STATUS_REQUESTED`.
2. The validators' oracle clients propose and approve the payout through the `svm.bank` multisig, whose signer
   weights follow stake with a 75% approval threshold. The payout is one Steem transaction with two operations: a
   `transfer` from `svm.bank` to your account with your memo byte for byte (so an exchange deposit tag arrives intact),
   and a `custom_json` with ID `svm-withdrawal` and JSON `{"withdrawal_id":"<id>"}` that links it to the withdrawal.
3. Validators attest the payout with `MsgAttestWithdrawalPayout`. At 2/3 of stake the withdrawal becomes
   `WITHDRAWAL_STATUS_PROCESSED`, with `steem_payout_txid` set.

On mainnet this usually takes a few minutes.

### Automatic refund

If no payout is attested within `withdrawal_timeout_blocks` (50,400 blocks) of the request, the chain refunds the
**net** amount to the sender in an end-block sweep, with no action from anyone, and the status becomes
`WITHDRAWAL_STATUS_REFUNDED`. The bridge fee is not refunded. A refund to a contract is a plain bank credit and runs
no contract code.

To keep a payout from racing the refund, the oracle clients stop approving a payout once fewer than 14,400 blocks
remain before the refund (`ORACLE_MULTISIG_PAYOUT_MARGIN_BLOCKS`, default 14400). If a payout still lands on Steem
after a refund, its late attestation is a no-op on SteemVM and only emits a
`withdrawal_payout_attested_after_refund` event for audit.

### Track a withdrawal

```bash
steemvmd query steembridge get-withdrawal <id> --node https://rpc.steemvmscan.com:443

curl https://api.steemvmscan.com/steemvm/steembridge/v1/withdrawal/<id>
```

Other queries: `list-withdrawal` (`/steemvm/steembridge/v1/withdrawal`), `requested-withdrawals`
(`/steemvm/steembridge/v1/requested_withdrawals`) and `processed-withdrawals`
(`/steemvm/steembridge/v1/processed_withdrawals`). The precompile's `BridgeOutRequested` event gives you the ID; a
Cosmos `bridge-out` emits the events `withdrawal_created` and `withdrawal_burned` with a `withdrawal_id` attribute.
Later, the chain emits `withdrawal_processed` when the payout is attested, or `withdrawal_refunded` when it refunds.

## Solvency

Every minted coin is backed by STEEM or SBD held in `svm.bank`, and the bridge-out guard stops more of an asset from
leaving than came in. `bridge-statistics` returns `total_minted_asteem`, `total_burned_asteem` and `net_outstanding`
(what `svm.bank` owes in STEEM). The project site <ProjectValue keyword="app_url" /> shows the `svm.bank` reserves
next to the supply.

## Further reading

- [steembridge module](/protocol/modules/steembridge) and [svm.bank multisig](/validate/svm-bank-multisig)
- [`oracle/PROTOCOL.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/oracle/PROTOCOL.md),
  the validators' bridge protocol (memo routing in §5, payouts in §11.4)
- [`docs/CLI_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/CLI_REFERENCE.md)
  for every `steembridge` command
