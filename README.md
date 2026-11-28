# BaseRelay Agent

**Autonomous On-Chain Micro-Task & Settlement Agent on Base.**

BaseRelay turns routine AI-agent work — price checks, scheduled jobs, verified micro-tasks — into
**real, verifiable on-chain transactions on Base**. One straight line:

> **Detect a condition → Execute on Base → Record the proof (txHash).**

Every agent that runs on BaseRelay produces continuous, organic, verifiable transaction growth for
the Base network — at an average gas cost of **< $0.001 per transaction**, which is exactly the kind
of high-frequency, low-value activity that only becomes viable on Base.

## Live Demo

**▶ https://koceeyoo.github.io/baserelay-agent/**

Open it and you immediately see:
- A **live feed of real transactions** read from the `AgentSettlement` contract's `TaskExecuted`
  events on Base Sepolia — every row links to its transaction on BaseScan. Nothing is mocked.
- **Total agent transactions executed** and **average gas cost**, computed from real receipts.
- A **"Trigger Agent Tx Now"** button: connect any wallet on Base Sepolia and execute a real agent
  task on-chain yourself, plus a **"Settle Micro"** action that moves a real 0.0001 ETH
  micro-settlement through the contract.

## Smart Contract

`AgentSettlement.sol` — deployed & verified on **Base Sepolia** (chain 84532):

| | |
|---|---|
| Contract | `0xe5583d29442C32b286BA91E5200F159666F2ceA0` |
| Explorer | https://sepolia.basescan.org/address/0xe5583d29442C32b286BA91E5200F159666F2ceA0 |
| Deploy tx | `0xd983f1a8818166559d3a8f9c1dd23a8a26af3360a322345ead1e248a3ca8cf4b` |

Functions:
- `executeTask(taskType, payloadHash)` — record one agent task execution on-chain (optionally
  carrying a micro-payment as settlement float).
- `settleMicro(to, taskType, payloadHash)` — execute a task and settle a micro-payment to another
  agent/account in the same transaction.
- `totalExecutions`, `totalSettledWei`, `executions(id)` — public, auditable counters and records.
- Events: `TaskExecuted`, `MicroSettlement` — the dashboard's live feed is built purely on these.

## How It Works

1. **Detect** — the agent watches a trigger: a price threshold, a routine schedule, or an
   off-chain micro-task verification.
2. **Execute** — it calls the settlement contract: a real transaction on Base.
3. **Prove** — the execution, payload hash, and any settlement are stored on-chain and stream into
   the dashboard with a BaseScan link.

## Tech Stack

Vite + React + TypeScript + Tailwind CSS + viem/wagmi · Solidity 0.8.24 · GitHub Pages (Actions).

## Local Development

```bash
npm install
npm run dev        # local dashboard
npm run build      # production build (base path /baserelay-agent/)
node scripts/compile.mjs   # compile contracts/AgentSettlement.sol
node scripts/deploy.mjs    # deploy to Base Sepolia (needs DEPLOYER_PRIVATE_KEY in .env + test ETH)
```

## Why Base

Agentic transactions are the next wave of on-chain activity: many agents × many routine tasks ×
all day. That volume only works where a transaction costs a fraction of a cent and confirms in
~2 seconds. BaseRelay is a minimal, working proof that this pattern runs today on Base — and a
reusable settlement primitive any agent builder can point their agent at.
