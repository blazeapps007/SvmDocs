---
sidebar_position: 2
---

# List of Precompiles

## Ethereum Precompiles

SteemVM's EVM includes Ethereum's standard precompiled contracts. They are always available and need no
entry in the EVM module parameters.

| Address | Name | Stateful | EIP |
| --- | --- | --- | --- |
| `0x0000000000000000000000000000000000000001` | ecRecover | No | |
| `0x0000000000000000000000000000000000000002` | SHA256 Hash | No | |
| `0x0000000000000000000000000000000000000003` | RIPEMD-160 Hash | No | |
| `0x0000000000000000000000000000000000000004` | Data Copy (identity) | No | |
| `0x0000000000000000000000000000000000000005` | MODEXP | No | [EIP-198](https://eips.ethereum.org/EIPS/eip-198) |
| `0x0000000000000000000000000000000000000006` | BN254 Add | No | [EIP-196](https://eips.ethereum.org/EIPS/eip-196) |
| `0x0000000000000000000000000000000000000007` | BN254 Scalar Mul | No | [EIP-196](https://eips.ethereum.org/EIPS/eip-196) |
| `0x0000000000000000000000000000000000000008` | BN254 Pairing | No | [EIP-197](https://eips.ethereum.org/EIPS/eip-197) |
| `0x0000000000000000000000000000000000000009` | BLAKE2 F | No | [EIP-152](https://eips.ethereum.org/EIPS/eip-152) |
| `0x000000000000000000000000000000000000000a` | KZG Point Evaluation | No | [EIP-4844](https://eips.ethereum.org/EIPS/eip-4844) |
| `0x000000000000000000000000000000000000000b` … `0x0000000000000000000000000000000000000011` | BLS12-381 operations | No | [EIP-2537](https://eips.ethereum.org/EIPS/eip-2537) |

## SteemVM Precompiles

These precompiles are listed in the EVM module's `active_static_precompiles` parameter (the SBD ERC-20 is a
dynamic precompile registered through `x/erc20` instead). All are active on mainnet. Check the live list with
`steemvmd query evm params` or `https://api.steemvmscan.com/cosmos/evm/vm/v1/params`.

| Address | Name | Stateful | Source | Reference |
| --- | --- | --- | --- | --- |
| `0x0000000000000000000000000000000000000100` | P256VERIFY (secp256r1 signature check) | No | go-ethereum (Osaka, [EIP-7951](https://eips.ethereum.org/EIPS/eip-7951)) from v0.0.9; cosmos/evm `p256` on v0.0.8 | [RIP-7212](https://github.com/ethereum/RIPs/blob/master/RIPS/rip-7212.md) interface |
| `0x0000000000000000000000000000000000000400` | Bech32 (`steem1…` ↔ `0x…`) | No | cosmos/evm | [Bech32I.sol](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/bech32/Bech32I.sol) |
| `0x0000000000000000000000000000000000000800` | Staking (Steem-identity gated) | Yes | cosmos/evm, wrapped by SteemVM | [Staking](./precompiles/staking.md) |
| `0x0000000000000000000000000000000000000801` | Distribution | Yes | cosmos/evm | [Distribution](./precompiles/distribution.md) |
| `0x0000000000000000000000000000000000000802` | ICS20 (IBC transfer) | Yes | cosmos/evm | [IBC Transfer](./precompiles/ibc-transfer.md) |
| `0x0000000000000000000000000000000000000804` | Bank | No (read-only) | cosmos/evm | [Bank](./precompiles/bank.md) |
| `0x0000000000000000000000000000000000000805` | Governance | Yes | cosmos/evm | [Governance](./precompiles/gov.md) |
| `0x0000000000000000000000000000000000000806` | Slashing | Yes | cosmos/evm | [ISlashing.sol](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/slashing/ISlashing.sol) |
| `0x0000000000000000000000000000000000000807` | ICS02 (IBC light client) | Yes | cosmos/evm | [ICS02I.sol](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/ics02/ICS02I.sol) |
| `0x0000000000000000000000000000000000000900` | Steem bridge and name service | Yes | SteemVM | [steembridge](./precompiles/steembridge.md) |
| `0x0000000000000000000000000000000000000901` | SBD ERC-20 (`asbd`) | Yes | SteemVM (`x/erc20` dynamic precompile) | [SBD ERC-20](./sbd-erc20/sbd-erc20.md) |
| `0x0000000000000000000000000000000000000902` | Oracle price feed | No (read-only) | SteemVM | [oracledata](./precompiles/oracledata.md) |

There is no precompile at `0x0000000000000000000000000000000000000803`.

### Bech32

The bech32 precompile converts between the two spellings of an account. Pass the prefix you want: `steem`
for accounts, `steemvaloper` for validator operators.

```solidity
function hexToBech32(address addr, string memory prefix) external returns (string memory bech32Address);
function bech32ToHex(string memory bech32Address) external returns (address addr);
```

### Slashing

The slashing precompile reads the consensus slashing state (`getSigningInfo(address consAddress)`,
`getSigningInfos(PageRequest)`, `getParams()`) and lets a jailed validator unjail itself with
`unjail(address validatorAddress)`, which must be called by the validator's own account
(`msg.sender == validatorAddress`). The oracle duty slashing of `x/oracle` is a separate SteemVM module with
no precompile.

### ICS02

The ICS02 precompile exposes IBC light clients (`updateClient`, `verifyMembership`, `verifyNonMembership`,
`getClientState`). It is meant for IBC relaying infrastructure. SteemVM has no IBC clients or channels yet.

## Further Reading

- [EVM Codes: Precompiled Contracts](https://www.evm.codes/precompiled)
- [cosmos/evm precompiles (v0.7.5)](https://github.com/cosmos/evm/tree/v0.7.5/precompiles)
