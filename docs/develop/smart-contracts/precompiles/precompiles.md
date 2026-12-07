# Precompiles

Stateful precompiles let dApps and users reach chain logic that lives outside the EVM. Through them a smart
contract can stake STEEM, claim rewards, vote on proposals, send IBC transfers, bridge STEEM back to Steem,
resolve Steem account names and read the validators' price feed, all with ordinary Solidity calls.

:::tip
**Note**: Precompiles behave like smart contracts that are compiled into the chain at fixed addresses.
When they change chain state (transactions) or read state data (queries) they are called "stateful";
when they only compute (like `SHA256`), they are "stateless".
:::

## Addresses

| Address | Precompile | Documentation |
| --- | --- | --- |
| `0x0000000000000000000000000000000000000100` | P256VERIFY | [List of precompiles](../list-precompiles.md) |
| `0x0000000000000000000000000000000000000400` | Bech32 | [List of precompiles](../list-precompiles.md#bech32) |
| `0x0000000000000000000000000000000000000800` | Staking | [Staking](./staking.md) |
| `0x0000000000000000000000000000000000000801` | Distribution | [Distribution](./distribution.md) |
| `0x0000000000000000000000000000000000000802` | ICS20 (IBC transfer) | [IBC Transfer](./ibc-transfer.md) |
| `0x0000000000000000000000000000000000000804` | Bank | [Bank](./bank.md) |
| `0x0000000000000000000000000000000000000805` | Governance | [Governance](./gov.md) |
| `0x0000000000000000000000000000000000000806` | Slashing | [List of precompiles](../list-precompiles.md#slashing) |
| `0x0000000000000000000000000000000000000807` | ICS02 (IBC client) | [List of precompiles](../list-precompiles.md#ics02) |
| `0x0000000000000000000000000000000000000900` | Steem bridge and name service | [steembridge](./steembridge.md) |
| `0x0000000000000000000000000000000000000901` | SBD ERC-20 | [SBD ERC-20](../sbd-erc20/sbd-erc20.md) |
| `0x0000000000000000000000000000000000000902` | Oracle price feed | [oracledata](./oracledata.md) |

Shared structs (`Coin`, `DecCoin`, `Dec`, `PageRequest`, `PageResponse`, `Height`) are described in
[Types](./types.md).

## Who can act for whom

The cosmos/evm module precompiles (staking, distribution, ICS20, gov, slashing) have no approval or allowance
system; only the SBD ERC-20 has the usual ERC-20 `approve`/`transferFrom`. Every state-changing method takes
the account it acts for as an argument (`delegatorAddress`, `voter`, `depositor`, `sender`, ...), and that
address **must equal `msg.sender`**, or the call reverts with
`msg.sender address … does not match the requester address …`. In practice:

- A user calling a precompile directly (from MetaMask, `cast send` or ethers.js) acts for their own account.
- A contract calling a precompile acts for **itself**: it passes `address(this)`, and the staked, voted or
  transferred funds are the contract's own. To stake for a user, the contract has to hold the funds itself.

The SteemVM precompiles take no such argument: `bridgeOut` and `confirmName` always act for `msg.sender`.

Query methods (`view`) need no authorization.

## Amounts and units

Amounts are integers in the base denomination: `asteem` for STEEM and `asbd` for SBD, both with 18 decimals.
`1 STEEM = 1000000000000000000` (`1e18`). Bridged amounts must also be whole millisteem (multiples of
`10^15`), because STEEM and SBD have 3 decimals on Steem.

## Using the interfaces

The upstream Solidity interfaces live in the cosmos/evm repository, under
[`precompiles/`](https://github.com/cosmos/evm/tree/v0.7.5/precompiles) at tag `v0.7.5`. SteemVM's own are in
its repository:
[`ISteemBridge.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/steembridge/ISteemBridge.sol)
and
[`IOracleData.sol`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/precompiles/oracledata/IOracleData.sol),
each next to an `abi.json`. Copy the interface files into your project (keep `common/Types.sol` next to
those that import `../common/Types.sol`) and call the constant instance each file declares, for example
`STAKING_CONTRACT` or `STEEMBRIDGE_CONTRACT`.

A precompile must be in the EVM parameter `active_static_precompiles` to be callable. Changing that list
takes a governance proposal.

:::tip
**Note**: Mainnet launched on release v0.0.8 with cosmos/evm v0.7.3. This reference follows the interfaces of
release v0.0.9 (cosmos/evm v0.7.5), which mainnet runs from the v0.0.9 upgrade height on.
:::

## Other Learning Resources

- [cosmos/evm precompiles source](https://github.com/cosmos/evm/tree/v0.7.5/precompiles)
- [SteemVM precompiles source](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9/precompiles)
- [EVM JSON-RPC reference in the SteemVM repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/EVM_JSONRPC_REFERENCE.md)
