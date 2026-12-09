---
sidebar_position: 6
---

# Governance

## Solidity Interface & ABI

`IGov.sol` is an interface through which Solidity contracts can interact with Cosmos SDK governance on
SteemVM: submit and cancel proposals, deposit, vote and read proposals, votes and parameters. This is
convenient for developers as they don’t need to know the implementation details behind the `x/gov` module.
Instead, they can take part in governance using the Ethereum interface they are familiar with.

- Address: `0x0000000000000000000000000000000000000805`
- Interface: [`IGov.sol` in cosmos/evm v0.7.5](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/gov/IGov.sol)
- ABI: [`abi.json`](https://github.com/cosmos/evm/blob/v0.7.5/precompiles/gov/abi.json)

Current SteemVM governance parameters (read them on-chain with `getParams()`):

| Parameter | Value |
| --- | --- |
| Minimum deposit | 10 STEEM |
| Deposit period | 2 days |
| Voting period | 7 days (proposal 2, from 2026-12-08) |
| Quorum / threshold / veto | 33.4% / 50% / 33.4% |
| Expedited: voting period / threshold / minimum deposit | 1 day / 66.7% / 50 STEEM |

Voting power comes from staked STEEM. A contract that has delegated (see [Staking](./staking.md)) can vote
with that stake.

## Transactions

Every transaction must be sent by the account it acts for: `proposer`, `depositor` or `voter` must equal
`msg.sender`, or the call reverts.

- `submitProposal`

    Submits a proposal from a JSON document and an initial deposit, and returns the proposal ID. The JSON
    has the fields `messages` (an array of Cosmos messages in canonical proto-JSON, each with its `@type`),
    `metadata`, `title`, `summary` and `expedited`. Each message must be in canonical form: it is decoded and
    re-encoded, and rejected if the bytes differ.

    ```solidity
    function submitProposal(
        address proposer,
        bytes calldata jsonProposal,
        Coin[] calldata deposit
    ) external returns (uint64 proposalId);
    ```

- `cancelProposal`

    Cancels a proposal. Only the proposer can cancel, and only while voting is open.

    ```solidity
    function cancelProposal(
        address proposer,
        uint64 proposalId
    ) external returns (bool success);
    ```

- `deposit`

    Adds a deposit to a proposal.

    ```solidity
    function deposit(
        address depositor,
        uint64 proposalId,
        Coin[] calldata amount
    ) external returns (bool success);
    ```

- `vote`

    Votes on a proposal.

    ```solidity
    function vote(
        address voter,
        uint64 proposalId,
        VoteOption option,
        string memory metadata
    ) external returns (bool success);
    ```

- `voteWeighted`

    Splits a vote over several options. `weight` is a decimal string, and the weights must add up to `"1"`.

    ```solidity
    function voteWeighted(
        address voter,
        uint64 proposalId,
        WeightedVoteOption[] calldata options,
        string memory metadata
    ) external returns (bool success);
    ```

## Queries

```solidity
function getVote(uint64 proposalId, address voter) external view returns (WeightedVote memory vote);

function getVotes(uint64 proposalId, PageRequest calldata pagination)
    external view returns (WeightedVote[] memory votes, PageResponse memory pageResponse);

function getDeposit(uint64 proposalId, address depositor) external view returns (DepositData memory deposit);

function getDeposits(uint64 proposalId, PageRequest calldata pagination)
    external view returns (DepositData[] memory deposits, PageResponse memory pageResponse);

function getTallyResult(uint64 proposalId) external view returns (TallyResultData memory tallyResult);

function getProposal(uint64 proposalId) external view returns (ProposalData memory proposal);

function getProposals(
    uint32 proposalStatus,
    address voter,
    address depositor,
    PageRequest calldata pagination
) external view returns (ProposalData[] memory proposals, PageResponse memory pageResponse);

function getParams() external view returns (Params memory params);

function getConstitution() external view returns (string memory constitution);
```

## Types

```solidity
enum VoteOption {
    Unspecified,
    Yes,
    Abstain,
    No,
    NoWithVeto
}

struct WeightedVote {
    uint64 proposalId;
    address voter;
    WeightedVoteOption[] options;
    string metadata;
}

struct WeightedVoteOption {
    VoteOption option;
    string weight;
}

struct DepositData {
    uint64 proposalId;
    address depositor;
    Coin[] amount;
}

struct TallyResultData {
    string yes;
    string abstain;
    string no;
    string noWithVeto;
}

struct ProposalData {
    uint64 id;
    string[] messages;
    uint32 status;
    TallyResultData finalTallyResult;
    uint64 submitTime;
    uint64 depositEndTime;
    Coin[] totalDeposit;
    uint64 votingStartTime;
    uint64 votingEndTime;
    string metadata;
    string title;
    string summary;
    address proposer;
}

struct Params {
    int64 votingPeriod;
    Coin[] minDeposit;
    int64 maxDepositPeriod;
    string quorum;
    string threshold;
    string vetoThreshold;
    string minInitialDepositRatio;
    string proposalCancelRatio;
    string proposalCancelDest;
    int64 expeditedVotingPeriod;
    string expeditedThreshold;
    Coin[] expeditedMinDeposit;
    bool burnVoteQuorum;
    bool burnProposalDepositPrevote;
    bool burnVoteVeto;
    string minDepositRatio;
}
```

## Events

```solidity
event SubmitProposal(address indexed proposer, uint64 proposalId);

event CancelProposal(address indexed proposer, uint64 proposalId);

event Deposit(address indexed depositor, uint64 proposalId, Coin[] amount);

event Vote(address indexed voter, uint64 proposalId, uint8 option);

event VoteWeighted(address indexed voter, uint64 proposalId, WeightedVoteOption[] options);
```

## Interact with the Solidity Interface

Copy `IGov.sol` and `common/Types.sol` from cosmos/evm v0.7.5 into your project and import the interface.
The contract below votes with its own stake and can submit a text proposal (one with no messages).

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./precompiles/gov/IGov.sol";

contract GovVoter {
    /// @dev Vote Yes on a proposal with this contract's stake.
    function voteYes(uint64 _proposalId) external returns (bool) {
        return GOV_CONTRACT.vote(address(this), _proposalId, VoteOption.Yes, "");
    }

    /// @dev Submit a text proposal, depositing 10 STEEM held by this contract.
    function proposeText(string calldata _title, string calldata _summary) external returns (uint64) {
        bytes memory json = abi.encodePacked(
            '{"messages":[],"metadata":"","title":"', _title,
            '","summary":"', _summary, '","expedited":false}'
        );
        Coin[] memory dep = new Coin[](1);
        dep[0] = Coin({denom: "asteem", amount: 10 ether}); // 10 STEEM
        return GOV_CONTRACT.submitProposal(address(this), json, dep);
    }

    /// @dev Read a proposal.
    function proposal(uint64 _proposalId) external view returns (ProposalData memory) {
        return GOV_CONTRACT.getProposal(_proposalId);
    }
}
```

:::tip
**Note**: The title and summary go into the JSON as they are. Do not pass text containing `"` or `\`
without escaping it, or the JSON will not parse.
:::
