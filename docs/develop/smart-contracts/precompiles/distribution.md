---
sidebar_position: 4
---

# Distribution

## Solidity Interface & ABI

`DistributionI.sol` is an interface through which Solidity contracts can interact with Cosmos SDK
distribution on SteemVM. This is convenient for developers as they don’t need to know the implementation
details behind the `x/distribution` module in the Cosmos SDK. Instead, they can claim staking rewards and
commission using the Ethereum interface they are familiar with.

- Address: `0x0000000000000000000000000000000000000801`
- Interface: [`DistributionI.sol` in cosmos/evm v0.7.5](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/distribution/DistributionI.sol)
- ABI: [`abi.json`](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/distribution/abi.json)

SteemVM has no inflation, so staking rewards come from fees: 50% of ordinary transaction fees and all of the
0.25% bridge fee on deposits and bridge-outs. The community pool receives 25% of ordinary transaction fees
(`community_tax` is 0). Rewards are paid in `asteem`, and in `asbd` where the fee was charged in SBD.

## Transactions

Every transaction must be sent by the account it acts for: `delegatorAddress`, `depositor`, or the
validator's operator account for `withdrawValidatorCommission`, must equal `msg.sender`, or the call reverts.

- `claimRewards`

    Claims all rewards of a delegator from up to `maxRetrieve` validators.

    ```solidity
    function claimRewards(
        address delegatorAddress,
        uint32 maxRetrieve
    ) external returns (bool success);
    ```

- `setWithdrawAddress`

    Changes the address that receives a delegator's rewards. The withdrawer cannot be a module account.

    ```solidity
    function setWithdrawAddress(
        address delegatorAddress,
        string memory withdrawerAddress
    ) external returns (bool success);
    ```

- `withdrawDelegatorRewards`

    Withdraws a delegator's rewards from one validator.

    ```solidity
    function withdrawDelegatorRewards(
        address delegatorAddress,
        string memory validatorAddress
    ) external returns (Coin[] calldata amount);
    ```

- `withdrawValidatorCommission`

    Withdraws a validator's accumulated commission. Must be sent from the validator operator's account.

    ```solidity
    function withdrawValidatorCommission(
        string memory validatorAddress
    ) external returns (Coin[] calldata amount);
    ```

- `fundCommunityPool`

    Sends coins from the depositor to the community pool.

    ```solidity
    function fundCommunityPool(
        address depositor,
        Coin[] memory amount
    ) external returns (bool success);
    ```

- `depositValidatorRewardsPool`

    Sends coins from the depositor to a validator's rewards pool, to be shared by its delegators.

    ```solidity
    function depositValidatorRewardsPool(
        address depositor,
        string memory validatorAddress,
        Coin[] memory amount
    ) external returns (bool success);
    ```

## Queries

- `validatorDistributionInfo`

    Returns a validator's commission and self-delegation rewards.

    ```solidity
    function validatorDistributionInfo(
        string memory validatorAddress
    )
        external
        view
        returns (ValidatorDistributionInfo calldata distributionInfo);
    ```

- `validatorOutstandingRewards`

    Returns a validator's outstanding (not yet withdrawn) rewards.

    ```solidity
    function validatorOutstandingRewards(
        string memory validatorAddress
    ) external view returns (DecCoin[] calldata rewards);
    ```

- `validatorCommission`

    Returns a validator's accumulated commission.

    ```solidity
    function validatorCommission(
        string memory validatorAddress
    ) external view returns (DecCoin[] calldata commission);
    ```

- `validatorSlashes`

    Returns a validator's slash events between two heights.

    ```solidity
    function validatorSlashes(
        string memory validatorAddress,
        uint64 startingHeight,
        uint64 endingHeight,
        PageRequest calldata pageRequest
    )
        external
        view
        returns (
            ValidatorSlashEvent[] calldata slashes,
            PageResponse calldata pageResponse
        );
    ```

- `delegationRewards`

    Returns the rewards a delegation to one validator has accrued.

    ```solidity
    function delegationRewards(
        address delegatorAddress,
        string memory validatorAddress
    ) external view returns (DecCoin[] calldata rewards);
    ```

- `delegationTotalRewards`

    Returns the rewards per validator and the total for a delegator.

    ```solidity
    function delegationTotalRewards(
        address delegatorAddress
    )
        external
        view
        returns (
            DelegationDelegatorReward[] calldata rewards,
            DecCoin[] calldata total
        );
    ```

- `delegatorValidators`

    Returns the validators a delegator has delegated to.

    ```solidity
    function delegatorValidators(
        address delegatorAddress
    ) external view returns (string[] calldata validators);
    ```

- `delegatorWithdrawAddress`

    Returns the address that receives a delegator's rewards.

    ```solidity
    function delegatorWithdrawAddress(
        address delegatorAddress
    ) external view returns (string memory withdrawAddress);
    ```

- `communityPool`

    Returns the coins in the community pool.

    ```solidity
    function communityPool() external view returns (DecCoin[] calldata coins);
    ```

The interface also declares these structs:

```solidity
struct ValidatorSlashEvent {
    uint64 validatorPeriod;
    Dec fraction;
}

struct ValidatorDistributionInfo {
    string operatorAddress;
    DecCoin[] selfBondRewards;
    DecCoin[] commission;
}

struct DelegationDelegatorReward {
    string validatorAddress;
    DecCoin[] reward;
}
```

## Events

```solidity
event ClaimRewards(address indexed delegatorAddress, uint256 amount);

event SetWithdrawerAddress(address indexed caller, string withdrawerAddress);

event WithdrawDelegatorReward(
    address indexed delegatorAddress,
    address indexed validatorAddress,
    uint256 amount
);

event WithdrawValidatorCommission(string indexed validatorAddress, uint256 commission);

event FundCommunityPool(address indexed depositor, string denom, uint256 amount);

event DepositValidatorRewardsPool(
    address indexed depositor,
    address indexed validatorAddress,
    string denom,
    uint256 amount
);
```

## Interact with the Solidity Interface

Below are some examples of how to interact with this Solidity interface from your smart contracts.
Copy `DistributionI.sol` and `common/Types.sol` from cosmos/evm v0.7.5 into your project and import the
interface:

```solidity
import "./precompiles/distribution/DistributionI.sol";
```

A contract can only claim rewards for its own delegations (for example those made by the `StakingVault`
in [Staking](./staking.md)), so it passes `address(this)`.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./precompiles/distribution/DistributionI.sol";

contract RewardsClaimer {
    /// @dev Withdraw this contract's rewards from one validator.
    function claimFrom(string memory _valAddr) external returns (Coin[] memory) {
        return DISTRIBUTION_CONTRACT.withdrawDelegatorRewards(address(this), _valAddr);
    }

    /// @dev Withdraw this contract's rewards from up to 10 validators.
    function claimAll() external returns (bool) {
        return DISTRIBUTION_CONTRACT.claimRewards(address(this), 10);
    }

    /// @dev Pending rewards of this contract's delegation to a validator.
    function pending(string memory _valAddr) external view returns (DecCoin[] memory) {
        return DISTRIBUTION_CONTRACT.delegationRewards(address(this), _valAddr);
    }

    /// @dev Accumulated commission of any validator.
    function commissionOf(string memory _valAddr) external view returns (DecCoin[] memory) {
        return DISTRIBUTION_CONTRACT.validatorCommission(_valAddr);
    }
}
```

A validator operator can withdraw commission straight from their own account:

```bash
cast send 0x0000000000000000000000000000000000000801 \
  "withdrawValidatorCommission(string)" steemvaloper1... \
  --rpc-url https://evm.steemvmscan.com --private-key $PRIVATE_KEY
```
