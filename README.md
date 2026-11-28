# BaseRelay Agent

**Autonomous On-Chain Micro-Task & Settlement Agent — one agent, every EVM network.**

BaseRelay turns routine AI-agent work — price checks, scheduled jobs, verified micro-tasks — into
**real, verifiable on-chain transactions**. One straight line:

> **Detect a condition → Execute on-chain → Record the proof (txHash).**

Born on Base, the same agent now runs identically on **Base, BNB Chain, Ink and Celo** — the exact
same `AgentSettlement` contract, deployed at the exact same address on every network, each seeded
with live agent transactions. Every agent that runs on BaseRelay produces continuous, organic,
verifiable transaction growth for its network — at an average gas cost of **< $0.001 per
transaction**, exactly the kind of high-frequency, low-value activity that only becomes viable on
cheap, fast chains.

## Live Demo

**▶ https://koceeyoo.github.io/baserelay-agent/**

Open it and you immediately see:
- A **network switcher** — Base Sepolia, BNB Chain Testnet, Ink Sepolia and Celo Sepolia — with a
  **live feed of real transactions** read from the `AgentSettlement` contract's `TaskExecuted`
  events on the selected network. Every row links to its transaction on that chain's explorer.
  Nothing is mocked.
- **Total agent transactions executed** and **average gas cost**, computed from real receipts.
- A **"Trigger Agent Tx Now"** button: connect any wallet on the selected network and execute a
  real agent task on-chain yourself, plus a **"Settle Micro"** action that moves a real 0.0001
  native-token micro-settlement through the contract.

## Smart Contract

`AgentSettlement.sol` — the same contract at the **same address on every network**:
`0xe5583d29442C32b286BA91E5200F159666F2ceA0` — source verified on Sourcify for each deployment,
each seeded with 4 live agent transactions (PRICE_CHECK, SCHEDULED_JOB, TASK_VERIFIED,
MICRO_SETTLEMENT):

| Network | Chain | Explorer | Deploy tx |
|---|---|---|---|
| Base Sepolia | 84532 | https://sepolia.basescan.org/address/0xe5583d29442C32b286BA91E5200F159666F2ceA0 | `0xd983f1a8818166559d3a8f9c1dd23a8a26af3360a322345ead1e248a3ca8cf4b` |
| BNB Chain Testnet | 97 | https://testnet.bscscan.com/address/0xe5583d29442C32b286BA91E5200F159666F2ceA0 | `0xa3a3c15ea65cca6441c89a7e9f73087f5ebb20aac17804c5f60c695220a2f0ab` |
| Ink Sepolia | 763373 | https://explorer-sepolia.inkonchain.com/address/0xe5583d29442C32b286BA91E5200F159666F2ceA0 | `0xf6ec6dde857fb1da7f6d1cca5e1a943b10130b9c51ae2434837b7319d71d5a7f` |
| Celo Sepolia | 11142220 | https://celo-sepolia.blockscout.com/address/0xe5583d29442C32b286BA91E5200F159666F2ceA0 | `0x14eec602372f18e2e2bc82d42ce759ccf17ca702afb5ca2cc5b018754fafed28` |
| opBNB Testnet | 5611 | https://testnet.opbnbscan.com/address/0xe5583d29442C32b286BA91E5200F159666F2ceA0 | `0xbfb3241afb07e86bd5fba97b349848c37158cd77951534a4bfd1c96d76369a6d` |

Grant targets: Base Builder Grants · BNB Chain Builder Grants · Ink Spark Grants · Prezenti
Grants (Celo Frontier).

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
2. **Execute** — it calls the settlement contract: a real transaction on the selected network.
3. **Prove** — the execution, payload hash, and any settlement are stored on-chain and stream into
   the dashboard with an explorer link.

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
