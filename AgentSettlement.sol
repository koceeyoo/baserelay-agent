// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AgentSettlement
/// @notice Minimal on-chain execution log + micro-settlement contract for
///         autonomous AI agents operating on Base. Every routine agent task
///         (price check, scheduled job, verified micro-task) is executed as a
///         real on-chain transaction and permanently recorded here, producing
///         verifiable, organic transaction growth for the Base network.
contract AgentSettlement {
    struct Execution {
        address agent;
        string taskType;
        bytes32 payloadHash;
        uint256 amount;
        uint256 timestamp;
    }

    event TaskExecuted(
        uint256 indexed taskId,
        address indexed agent,
        string taskType,
        bytes32 payloadHash,
        uint256 amount,
        uint256 timestamp
    );

    event MicroSettlement(
        uint256 indexed taskId,
        address indexed from,
        address indexed to,
        uint256 amount,
        uint256 timestamp
    );

    uint256 public totalExecutions;
    uint256 public totalSettledWei;
    mapping(uint256 => Execution) public executions;

    /// @notice Record one agent task execution on-chain. Optionally carries a
    ///         micro-payment that is held by the contract as settlement float.
    /// @param taskType    Short machine-readable task label, e.g. "PRICE_CHECK".
    /// @param payloadHash Hash of the off-chain task payload / evidence.
    /// @return taskId     Sequential id of the recorded execution.
    function executeTask(string calldata taskType, bytes32 payloadHash)
        external
        payable
        returns (uint256 taskId)
    {
        taskId = totalExecutions;
        executions[taskId] = Execution({
            agent: msg.sender,
            taskType: taskType,
            payloadHash: payloadHash,
            amount: msg.value,
            timestamp: block.timestamp
        });
        totalExecutions += 1;
        totalSettledWei += msg.value;
        emit TaskExecuted(taskId, msg.sender, taskType, payloadHash, msg.value, block.timestamp);
    }

    /// @notice Execute a task and settle a micro-payment to another agent /
    ///         account in the same transaction.
    /// @param to          Recipient of the micro-settlement.
    /// @param taskType    Short machine-readable task label.
    /// @param payloadHash Hash of the off-chain task payload / evidence.
    /// @return taskId     Sequential id of the recorded execution.
    function settleMicro(address payable to, string calldata taskType, bytes32 payloadHash)
        external
        payable
        returns (uint256 taskId)
    {
        require(msg.value > 0, "settlement requires value");
        require(to != address(0), "invalid recipient");

        taskId = totalExecutions;
        executions[taskId] = Execution({
            agent: msg.sender,
            taskType: taskType,
            payloadHash: payloadHash,
            amount: msg.value,
            timestamp: block.timestamp
        });
        totalExecutions += 1;
        totalSettledWei += msg.value;

        (bool ok, ) = to.call{value: msg.value}("");
        require(ok, "settlement transfer failed");

        emit TaskExecuted(taskId, msg.sender, taskType, payloadHash, msg.value, block.timestamp);
        emit MicroSettlement(taskId, msg.sender, to, msg.value, block.timestamp);
    }
}
