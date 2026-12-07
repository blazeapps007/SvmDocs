---
sidebar_position: 7
---

# Bank

## Solidity Interface & ABI

`IBank.sol` is a read-only interface to the Cosmos SDK `x/bank` module. It returns token balances and
supplies as ERC-20 contract addresses and amounts, so a contract can list the tokens an account holds without
knowing their Cosmos denominations.

- Address: `0x0000000000000000000000000000000000000804`
- Interface: [`IBank.sol` in cosmos/evm v0.7.5](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/bank/IBank.sol)
- ABI: [`abi.json`](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/bank/abi.json)

The bank precompile only reports coins that have an ERC-20 representation (a token pair in `x/erc20`, or an
IBC voucher). On SteemVM that is SBD, at `0x0000000000000000000000000000000000000901`. Native STEEM
(`asteem`) has no ERC-20 token pair, so it does **not** appear in these results: read a STEEM balance with
`address(account).balance`, like ether on Ethereum.

```solidity
/// @dev Balance specifies the ERC20 contract address and the amount of tokens.
struct Balance {
    /// contractAddress defines the ERC20 contract address.
    address contractAddress;
    /// amount of tokens
    uint256 amount;
}
```

## Queries

The bank precompile has no transactions. Its methods are:

- `balances`

    Returns the balances of an account, one entry per coin with an ERC-20 address.

    ```solidity
    function balances(
        address account
    ) external view returns (Balance[] memory balances);
    ```

- `totalSupply`

    Returns the total supply of every coin with an ERC-20 address.

    ```solidity
    function totalSupply() external view returns (Balance[] memory totalSupply);
    ```

- `supplyOf`

    Returns the total supply of one coin, given its ERC-20 address. Returns 0 for an unknown address.

    ```solidity
    function supplyOf(
        address erc20Address
    ) external view returns (uint256 totalSupply);
    ```

## Interact with the Solidity Interface

Copy `IBank.sol` from cosmos/evm v0.7.5 into your project and import it.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./precompiles/bank/IBank.sol";

contract SupplyReader {
    address constant SBD = 0x0000000000000000000000000000000000000901;

    /// @dev Total SBD on SteemVM, in asbd (18 decimals).
    function sbdSupply() external view returns (uint256) {
        return IBANK_CONTRACT.supplyOf(SBD);
    }

    /// @dev Every ERC-20-represented balance of an account, plus its native STEEM balance.
    function holdings(address account)
        external
        view
        returns (Balance[] memory tokens, uint256 steem)
    {
        tokens = IBANK_CONTRACT.balances(account);
        steem = account.balance;
    }
}
```

From the command line:

```bash
cast call 0x0000000000000000000000000000000000000804 \
  "supplyOf(address)(uint256)" 0x0000000000000000000000000000000000000901 \
  --rpc-url https://evm.steemvmscan.com
```
