# Ante handler

## Abstract

The ante handler runs before every transaction's messages: it checks signatures, sequence numbers and fees, and
deducts the fee. SteemVM uses cosmos/evm's ante handler for Ethereum transactions and its **own copy** of cosmos/evm's
Cosmos-transaction chain for everything else
([`app/ante_steembridge.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/ante_steembridge.go)).
The copy exists because cosmos/evm exposes no way to add a decorator to its Cosmos chain. It differs from upstream in
two places:

- the two fee-charging decorators are wrapped by a **fee exemption** for validator attestations and name
  confirmations;
- the authz limiter blocks two more message types, `MsgCreateValidator` and `MsgEditValidator`, to protect the
  [validator identity gate](staking.md#validator-identity-gate).

The copy is re-compared with cosmos/evm's `ante/cosmos.go` on every cosmos/evm release. For cosmos/evm v0.7.4 and
v0.7.5 (release v0.0.9) that file is unchanged.

## Dispatch

| Transaction | Handler |
| --- | --- |
| First extension option is `/cosmos.evm.vm.v1.ExtensionOptionsEthereumTx` (an Ethereum transaction wrapped in `MsgEthereumTx`) | cosmos/evm's EVM ante handler |
| Anything else, including a Cosmos transaction carrying the dynamic-fee extension option | SteemVM's Cosmos ante chain |

A Cosmos transaction with the dynamic-fee extension can hold any Cosmos message, so it runs SteemVM's chain rather
than upstream's copy: the authz limiter and the fee exemption must apply to it too. The only extension options
accepted are the Ethereum one and the dynamic-fee one (`HasDynamicFeeExtensionOption`).

From the v0.0.9 upgrade (cosmos/evm v0.7.5), a `MsgEthereumTx` only executes if the EVM ante handler verified it for
the same sender in the same transaction. A `MsgEthereumTx` wrapped in authz `MsgExec`, a governance proposal or an
interchain-account packet therefore cannot run. The block proposer also re-runs the full ante chain on every
transaction it puts in a block, so an expired transaction is not proposed.

## Cosmos ante chain

The decorators run in this order:

| # | Decorator | What it does |
| --- | --- | --- |
| 1 | `RejectMessagesDecorator` (cosmos/evm) | Rejects a `MsgEthereumTx` in a Cosmos transaction |
| 2 | `AuthzLimiterDecorator` (cosmos/evm) | Rejects `MsgGrant` and `MsgExec` (also nested) for the [blocked types](#authz-limits) |
| 3 | `SetUpContextDecorator` (SDK) | Sets the gas meter from the transaction's gas limit |
| 4 | `ExtensionOptionsDecorator` (SDK) | Only the extension options above |
| 5 | `ValidateBasicDecorator` (SDK) | Stateless message checks |
| 6 | `TxTimeoutHeightDecorator` (SDK) | Timeout height |
| 7 | `ValidateMemoDecorator` (SDK) | Memo length (`max_memo_characters`) |
| 8 | Fee exemption, wrapping `MinGasPriceDecorator` (cosmos/evm), `ConsumeGasForTxSizeDecorator` (SDK) and `DeductFeeDecorator` (SDK) | See [Fees](#fees) |
| 9 | `SetPubKeyDecorator` (SDK) | Stores the signer's public key |
| 10 | `ValidateSigCountDecorator` (SDK) | Signature count limit |
| 11 | `SigGasConsumeDecorator` (SDK) | Charges gas for signature verification (`eth_secp256k1` aware) |
| 12 | `SigVerificationDecorator` (SDK) | Verifies the signatures |
| 13 | `IncrementSequenceDecorator` (SDK) | Increments the signer's sequence |
| 14 | `RedundantRelayDecorator` (ibc-go) | Rejects IBC relay transactions that do nothing new |

### Fees

When a transaction doesn't qualify for the exemption, the three wrapped decorators run in upstream's order:

1. `MinGasPriceDecorator` rejects a fee below the feemarket's global `min_gas_price` (1 gwei) times the gas limit;
2. `ConsumeGasForTxSizeDecorator` charges gas per byte of the transaction;
3. `DeductFeeDecorator` deducts the fee from the payer (or a fee grant). SteemVM doesn't set cosmos/evm's
   `DynamicFeeChecker` option (`app/ante.go`), so the Cosmos SDK's default fee checker applies: when the transaction
   enters a node's mempool (CheckTx), the fee must also meet that node's local `minimum-gas-prices`, and the
   transaction's priority is its gas price. cosmos/evm's dynamic fee checker (EIP-1559 style tips for Cosmos
   transactions) is not used.

The fee goes to `fee_collector`, and the next block's [fee split](steembridge.md#fee-split-and-burn) divides it.

### Fee exemption

All three wrapped decorators are skipped, so the transaction pays no fee and no tx-size gas, when **every** message
of the transaction qualifies:

| Message | Qualifies when | Cap |
| --- | --- | --- |
| `MsgAttestDeposit` | the signer is a currently bonded validator and the keeper would accept the attestation, or it would be a harmless duplicate (`ValidateDepositAcceptance`) | 100 per validator per block, shared |
| `MsgAttestWithdrawalPayout` | same rule (`ValidateWithdrawalProcessedAcceptance`) | shared with the above |
| `MsgSubmitNameRegistration` | same rule (`ValidateNameRegistrationAcceptance`) | shared with the above |
| `MsgConfirmName` | the signer is the destination of a registration awaiting confirmation (`ValidateNameConfirmationAcceptance`), and the same `registration_id` doesn't appear twice in the transaction | 10 per address per block |

"Harmless duplicate" means the event was already resolved or this validator already attested it: the message will
succeed as a no-op, so it isn't charged. A rejection (bridge disabled, wrong gateway, a Steem block before the anchor,
a payout that doesn't match its withdrawal) is not harmless, and the transaction pays the normal fee.

The caps are counted in the `steembridge` store (`ante/free_deposit_counter/` and `ante/free_confirm_counter/`) and
reset lazily when the block height changes. Over the cap, the transaction is not rejected: it pays the normal fee.
That is why the error codes 1110 and 1118 exist but are never returned.

Not exempt: `MsgBridgeOut`, price-feed prevotes and votes (`x/oracle/data`), and any transaction mixing a qualifying
message with another message. Fee exemption also doesn't apply to Ethereum transactions: calling `confirmName` on the
steembridge precompile pays normal gas.

### Authz limits

These message types can never be granted with authz `MsgGrant` or executed inside `MsgExec`, at any nesting depth:

| Message | Why |
| --- | --- |
| `/cosmos.evm.vm.v1.MsgEthereumTx` | cosmos/evm default: an Ethereum transaction must be signed by its own sender |
| `/cosmos.vesting.v1beta1.MsgCreateVestingAccount` | cosmos/evm default |
| `/cosmos.staking.v1beta1.MsgCreateValidator` | SteemVM: validator creation stays a direct action of the operator |
| `/cosmos.staking.v1beta1.MsgEditValidator` | SteemVM: same, for edits |

The identity rule itself is enforced in x/staking's message server, so it would hold even through authz; the limiter
is defence in depth.

## Ethereum transactions

Ethereum transactions use cosmos/evm v0.7.5's EVM ante handler unchanged: it verifies the signature and chain ID
(81630), checks the nonce, checks that the fee cap covers the base fee and the sender can pay `gas limit × price`,
deducts the fee, and records the verified sender. The per-transaction gas cap from the v0.0.9 upgrade (Osaka,
EIP-7825) is 16,777,216. See the [evm](evm.md) and [feemarket](feemarket.md) modules and
[Gas and fees](../concepts/gas-and-fees.md).

## Unordered transactions

The auth module is configured with `EnableUnorderedTransactions: true` (`app/app_config.go`), so Cosmos transactions
may be sent as unordered transactions with a timeout instead of a sequence number. See
[Transactions](../concepts/transactions.md).
