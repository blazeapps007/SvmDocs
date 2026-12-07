---
sidebar_position: 9
---
# Multisig

Learn how to generate, sign and broadcast a transaction from a keyring multisig account.

A **multisig account** is a SteemVM account whose key requires more than one signature to sign transactions.
This increases the security of the account, or requires the consent of several parties before funds move.
A multisig account is defined by:

- the threshold number of signatures required
- the public keys involved in signing

To spend from a multisig account, each party signs the transaction individually. The signatures are then combined
into one multi-signature. If fewer than the threshold number of signatures are present, the multi-signature is invalid.

:::note
**Two different multisigs.** This page is about **Cosmos SDK multisig accounts on SteemVM** (`steem1…` addresses made
of several `eth_secp256k1` keys). It has nothing to do with **`svm.bank`**, the bridge gateway, which is a multisig
account on the **Steem** blockchain whose authority is held by SteemVM's validators. For that one, see
[svm.bank multisig](/validate/svm-bank-multisig).
:::

:::warning
Cosmos multisig accounts can only sign **Cosmos** transactions (with `steemvmd`). They cannot sign Ethereum
transactions, so you cannot use them from MetaMask, and they cannot deploy or call contracts directly.
For an EVM multisig, use a multisig contract (for example a Safe-style contract) instead.
:::

## Generate a Multisig key

```bash
steemvmd keys add --multisig=name1,name2,name3[...] --multisig-threshold=K new_key_name
```

`K` is the minimum number of private keys that must sign the transactions that carry the public key's address as
signer.

The `--multisig` flag lists the names of the keys whose public keys will be combined into the new multisig public key,
which is stored as `new_key_name` in the local keyring. All names given to `--multisig` must already exist in the local
keyring (for keys held by other people, add only their public key, see below).

Unless the flag `--nosort` is set, the order of the keys on the command line does not matter: the keys are sorted by
address, so the following commands generate two identical keys:

```bash
steemvmd keys add --multisig=p1,p2,p3 --multisig-threshold=2 multisig_address
steemvmd keys add --multisig=p2,p3,p1 --multisig-threshold=2 multisig_address
```

Multisig addresses can also be generated on the fly and printed with `keys show`:

```bash
steemvmd keys show --multisig-threshold=K name1 name2 name3 [...]
```

## Signing a transaction

The commands below use mainnet's chain ID. Add `--node <your node's RPC>` if you don't run them on the node itself.
The outputs come from a test run of the same steps on a local `steemvmd` chain, so your addresses and keys will differ.

### Step 1: Create the multisig key

Let's assume that you hold `test1` and `test2`, and want to make a 2-of-3 multisig account with `test3`,
held by someone else.

First import the public key of `test3` into your keyring. Its owner gets it with
`steemvmd keys show test3 -p`:

```sh
steemvmd keys add \
    test3 \
    --pubkey='{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"<base64 public key of test3>"}'
```

Generate the multisig key with a 2/3 threshold:

```sh
steemvmd keys add \
    multi \
    --multisig=test1,test2,test3 \
    --multisig-threshold=2
```

You can see its address and details:

```sh
$ steemvmd keys show multi
- address: steem16ujvckcf0zqter2tlw2760jehmp5c6n03s0kw6
  name: multi
  pubkey: '{"@type":"/cosmos.crypto.multisig.LegacyAminoPubKey","threshold":2,"public_keys":[{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"AqY2JSq5ymLXiqPyk8YnIrAjNNmb9TbntR62Jx7UiH0z"},{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"A/ebIMKfLVEd/cYhF9SDRQ3aSm659llh0o7w4OI7Vo+e"},{"@type":"/cosmos.evm.crypto.v1.ethsecp256k1.PubKey","key":"A1S/PzybrE6uFT2z51QPrCZZ46/fwz5vZ3v81FrfrLgI"}]}'
  type: multi
```

Let's add 10 STEEM to the multisig wallet:

```bash
steemvmd tx bank send \
    test1 \
    steem16ujvckcf0zqter2tlw2760jehmp5c6n03s0kw6 \
    10000000000000000000asteem \
    --chain-id=SteemVM-Manaslu-81630 \
    --gas-prices=1000000000asteem
```

### Step 2: Create the multisig transaction

We want to send 5 STEEM from the multisig account to `steem129ufrjuzmw5l0sq59v5s7x8hk7vdhkvtspdpdv`.

```bash
steemvmd tx bank send \
    steem16ujvckcf0zqter2tlw2760jehmp5c6n03s0kw6 \
    steem129ufrjuzmw5l0sq59v5s7x8hk7vdhkvtspdpdv \
    5000000000000000000asteem \
    --gas=200000 \
    --gas-prices=1000000000asteem \
    --chain-id=SteemVM-Manaslu-81630 \
    --generate-only > unsignedTx.json
```

The file `unsignedTx.json` contains the unsigned transaction encoded in JSON.
The fee is 200000 gas × 1 gwei = `200000000000000asteem`.

```json
{
  "body": {
    "messages": [
      {
        "@type": "/cosmos.bank.v1beta1.MsgSend",
        "from_address": "steem16ujvckcf0zqter2tlw2760jehmp5c6n03s0kw6",
        "to_address": "steem129ufrjuzmw5l0sq59v5s7x8hk7vdhkvtspdpdv",
        "amount": [
          {
            "denom": "asteem",
            "amount": "5000000000000000000"
          }
        ]
      }
    ],
    "memo": "",
    "timeout_height": "0",
    "unordered": false,
    "timeout_timestamp": null,
    "extension_options": [],
    "non_critical_extension_options": []
  },
  "auth_info": {
    "signer_infos": [],
    "fee": {
      "amount": [
        {
          "denom": "asteem",
          "amount": "200000000000000"
        }
      ],
      "gas_limit": "200000",
      "payer": "",
      "granter": ""
    },
    "tip": null
  },
  "signatures": []
}
```

### Step 3: Sign individually

Sign with `test1` and `test2` and create individual signatures. Each signer needs `unsignedTx.json` and can sign on
their own machine.

```sh
steemvmd tx sign \
    unsignedTx.json \
    --multisig=steem16ujvckcf0zqter2tlw2760jehmp5c6n03s0kw6 \
    --from=test1 \
    --output-document=test1sig.json \
    --chain-id=SteemVM-Manaslu-81630
```

```sh
steemvmd tx sign \
    unsignedTx.json \
    --multisig=steem16ujvckcf0zqter2tlw2760jehmp5c6n03s0kw6 \
    --from=test2 \
    --output-document=test2sig.json \
    --chain-id=SteemVM-Manaslu-81630
```

### Step 4: Create multisignature

Combine the signatures to sign the transaction:

```sh
steemvmd tx multisign \
    unsignedTx.json \
    multi \
    test1sig.json test2sig.json \
    --output-document=signedTx.json \
    --chain-id=SteemVM-Manaslu-81630
```

The transaction is now signed. Multisig signatures use the Amino JSON sign mode (`SIGN_MODE_LEGACY_AMINO_JSON`);
`SIGN_MODE_DIRECT` is not supported for multisig:

```json
{
  "body": { ... },
  "auth_info": {
    "signer_infos": [
      {
        "public_key": {
          "@type": "/cosmos.crypto.multisig.LegacyAminoPubKey",
          "threshold": 2,
          "public_keys": [
            {
              "@type": "/cosmos.evm.crypto.v1.ethsecp256k1.PubKey",
              "key": "AqY2JSq5ymLXiqPyk8YnIrAjNNmb9TbntR62Jx7UiH0z"
            },
            {
              "@type": "/cosmos.evm.crypto.v1.ethsecp256k1.PubKey",
              "key": "A/ebIMKfLVEd/cYhF9SDRQ3aSm659llh0o7w4OI7Vo+e"
            },
            {
              "@type": "/cosmos.evm.crypto.v1.ethsecp256k1.PubKey",
              "key": "A1S/PzybrE6uFT2z51QPrCZZ46/fwz5vZ3v81FrfrLgI"
            }
          ]
        },
        "mode_info": {
          "multi": {
            "bitarray": {
              "extra_bits_stored": 3,
              "elems": "wA=="
            },
            "mode_infos": [
              {
                "single": {
                  "mode": "SIGN_MODE_LEGACY_AMINO_JSON"
                }
              },
              {
                "single": {
                  "mode": "SIGN_MODE_LEGACY_AMINO_JSON"
                }
              }
            ]
          }
        },
        "sequence": "0"
      }
    ],
    "fee": {
      "amount": [
        {
          "denom": "asteem",
          "amount": "200000000000000"
        }
      ],
      "gas_limit": "200000",
      "payer": "",
      "granter": ""
    },
    "tip": null
  },
  "signatures": [
    "<combined multi-signature, base64>"
  ]
}
```

### Step 5: Broadcast transaction

```sh
steemvmd tx broadcast signedTx.json \
    --chain-id=SteemVM-Manaslu-81630
```

`tx broadcast` uses the `sync` broadcast mode by default: it returns once the transaction passed the node's checks.
Check that it was included in a block with `steemvmd query tx <txhash>` (or `steemvmd query wait-tx <txhash>`).
In the walkthrough above, the multisig account ended with 4.9998 STEEM: 10 STEEM, minus the 5 STEEM sent,
minus the 0.0002 STEEM fee.
