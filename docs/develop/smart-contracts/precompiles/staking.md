---
sidebar_position: 3
---

# Staking

## Solidity Interface & ABI

`StakingI.sol` is an interface through which Solidity contracts can interact with Cosmos SDK staking on
SteemVM. This is convenient for developers as they don’t need to know the implementation details behind the
`x/staking` module in the Cosmos SDK. Instead, they can stake STEEM using the Ethereum interface they are
familiar with.

- Address: `0x0000000000000000000000000000000000000800`
- Interface: [`StakingI.sol` in cosmos/evm v0.7.5](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/staking/StakingI.sol)
- ABI: [`abi.json`](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/staking/abi.json)

The bond denomination is `asteem` (18 decimals), so amounts are in wei-style units: `1 STEEM = 1e18`.
Validator addresses are passed as `steemvaloper1…` strings in most methods, and as the operator's `0x`
address where the parameter type is `address`.

On SteemVM this precompile is built on the identity-gated staking message server (`app/stakinggate`), so
`createValidator` and `editValidator` follow the same Steem identity rule as the CLI. See
[Validator identity gate](#validator-identity-gate) below.

## Transactions

Every transaction must be sent by the account it acts for: `delegatorAddress` (or `validatorAddress` for
`createValidator` and `editValidator`) must equal `msg.sender`, or the call reverts. A contract that calls
these methods stakes its own STEEM.

- `createValidator`

    Creates a new validator with a self-delegation of `value` asteem.

    ```solidity
    function createValidator(
        Description calldata description,
        CommissionRates calldata commissionRates,
        uint256 minSelfDelegation,
        address validatorAddress,
        string memory pubkey,
        uint256 value
    ) external returns (bool success);
    ```

- `editValidator`

    Edits a validator's description, commission rate and minimum self-delegation. Use the string
    `"[do-not-modify]"` for description fields to keep, and `-1` (`DO_NOT_MODIFY_COMMISSION_RATE`,
    `DO_NOT_MODIFY_MIN_SELF_DELEGATION`) for numbers to keep.

    ```solidity
    function editValidator(
        Description calldata description,
        address validatorAddress,
        int256 commissionRate,
        int256 minSelfDelegation
    ) external returns (bool success);
    ```

- `delegate`

    `delegate` defines a method for performing a delegation of coins from a delegator to a validator.

    ```solidity
    function delegate(
        address delegatorAddress,
        string memory validatorAddress,
        uint256 amount
    ) external returns (bool success);
    ```

- `undelegate`

    `undelegate` defines a method for performing an undelegation from a delegate and a validator.
    The coins return after the unbonding period of 21 days.

    ```solidity
    function undelegate(
        address delegatorAddress,
        string memory validatorAddress,
        uint256 amount
    ) external returns (int64 completionTime);
    ```

- `redelegate`

    `redelegate` defines a method for performing a redelegation
    of coins from a delegator and source validator to a destination validator.

    ```solidity
    function redelegate(
        address delegatorAddress,
        string memory validatorSrcAddress,
        string memory validatorDstAddress,
        uint256 amount
    ) external returns (int64 completionTime);
    ```

- `cancelUnbondingDelegation`

    `cancelUnbondingDelegation` allows delegators to cancel the unbondingDelegation entry
    and to delegate back to a previous validator.

    ```solidity
    function cancelUnbondingDelegation(
        address delegatorAddress,
        string memory validatorAddress,
        uint256 amount,
        uint256 creationHeight
    ) external returns (bool success);
    ```

## Queries

- `delegation`

    Returns the shares and the balance a delegator has delegated to a validator.

    ```solidity
    function delegation(
        address delegatorAddress,
        string memory validatorAddress
    ) external view returns (uint256 shares, Coin calldata balance);
    ```

- `unbondingDelegation`

    Returns the delegation shares and coins that are currently unbonding for a delegator and validator pair.

    ```solidity
    function unbondingDelegation(
        address delegatorAddress,
        string memory validatorAddress
    )
        external
        view
        returns (UnbondingDelegationOutput calldata unbondingDelegation);
    ```

- `validator`

    Queries validator info for a validator, given its operator's `0x` address.

    ```solidity
    function validator(
        address validatorAddress
    ) external view returns (Validator calldata validator);
    ```

- `validators`

    Queries all validators that match the given status (for example `"BOND_STATUS_BONDED"`).

    ```solidity
    function validators(
        string memory status,
        PageRequest calldata pageRequest
    )
        external
        view
        returns (
            Validator[] calldata validators,
            PageResponse calldata pageResponse
        );
    ```

- `redelegation`

    Queries all redelegations from a source to a destination validator for a given delegator.

    ```solidity
    function redelegation(
        address delegatorAddress,
        string memory srcValidatorAddress,
        string memory dstValidatorAddress
    ) external view returns (RedelegationOutput calldata redelegation);
    ```

- `redelegations`

    Queries all redelegations based on the specified criteria:
    for a given delegator and/or origin validator address
    and/or destination validator address
    in a specified pagination manner.

    ```solidity
    function redelegations(
        address delegatorAddress,
        string memory srcValidatorAddress,
        string memory dstValidatorAddress,
        PageRequest calldata pageRequest
    )
        external
        view
        returns (
            RedelegationResponse[] calldata response,
            PageResponse calldata pageResponse
        );
    ```

## Events

Each of the transactions emits its corresponding event. These are:

```solidity
event CreateValidator(address indexed validatorAddress, uint256 value);

event EditValidator(
    address indexed validatorAddress,
    int256 commissionRate,
    int256 minSelfDelegation
);

event Delegate(
    address indexed delegatorAddress,
    address indexed validatorAddress,
    uint256 amount,
    uint256 newShares
);

event Unbond(
    address indexed delegatorAddress,
    address indexed validatorAddress,
    uint256 amount,
    uint256 completionTime
);

event Redelegate(
    address indexed delegatorAddress,
    address indexed validatorSrcAddress,
    address indexed validatorDstAddress,
    uint256 amount,
    uint256 completionTime
);

event CancelUnbondingDelegation(
    address indexed delegatorAddress,
    address indexed validatorAddress,
    uint256 amount,
    uint256 creationHeight
);
```

## Validator identity gate

SteemVM has no anonymous validators. `createValidator` and `editValidator` are refused unless
`description.moniker` is a Steem account name with an **active** name-service link owned by the operator's account
(registered on Steem and confirmed with `confirmName`; see [steembridge](./steembridge.md)).

Until the v0.0.9 upgrade, `description.details` must also embed the account's three Steem public keys in the form
`owner=STM...;active=STM...;posting=STM...`. From v0.0.9, `details` is free text.

An edit is checked on the moniker it leaves in place, so the identity can be changed but never removed. An edit
that sends `"[do-not-modify]"` for the moniker always passes the gate
(before v0.0.9, the same applied to details). The rule is enforced
in one place for every route: direct Cosmos transactions, interchain accounts, governance and this precompile
(authz can't carry validator creation or edits at all). See
[Run a validator](/validate/mainnet) for the full procedure.

## Interact with the Solidity Interface

Below are some examples of how to interact with this Solidity interface from your smart contracts.
Copy `StakingI.sol` and `common/Types.sol` from cosmos/evm v0.7.5 into your project and import the interface:

```solidity
import "./precompiles/staking/StakingI.sol";
```

The contract stakes its **own** STEEM, so it passes `address(this)` as the delegator. Users fund it by
sending STEEM along with the call.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./precompiles/staking/StakingI.sol";

contract StakingVault {
    /// @dev Delegate the STEEM sent with this call (msg.value, in asteem) to a validator.
    /// @param _validatorAddr The validator's steemvaloper1... address.
    function stake(string memory _validatorAddr) external payable returns (bool) {
        return STAKING_CONTRACT.delegate(address(this), _validatorAddr, msg.value);
    }

    /// @dev Start unbonding; returns the completion time (21 days later).
    function unstake(string memory _validatorAddr, uint256 _amount) external returns (int64) {
        return STAKING_CONTRACT.undelegate(address(this), _validatorAddr, _amount);
    }

    /// @dev Move stake from one validator to another without unbonding.
    function move(
        string memory _validatorSrcAddr,
        string memory _validatorDstAddr,
        uint256 _amount
    ) external returns (int64) {
        return STAKING_CONTRACT.redelegate(address(this), _validatorSrcAddr, _validatorDstAddr, _amount);
    }

    /// @dev Read this contract's delegation to a validator.
    function getDelegation(string memory _validatorAddr)
        external
        view
        returns (uint256 shares, Coin memory balance)
    {
        return STAKING_CONTRACT.delegation(address(this), _validatorAddr);
    }
}
```

:::tip
**Note**: This example has no access control. A real vault must record who deposited what and restrict who
can unstake and withdraw.
:::

To stake from your own account instead, call the precompile directly, for example with Foundry:

```bash
cast send 0x0000000000000000000000000000000000000800 \
  "delegate(address,string,uint256)" 0xYourAddress steemvaloper1... 1000000000000000000 \
  --rpc-url https://evm.steemvmscan.com --private-key $PRIVATE_KEY
```
