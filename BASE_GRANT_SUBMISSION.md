# Base Builder Grants — Submission Draft (BaseRelay Agent)

> Prepared answers for the official Base Builder Grants form. Paste-ready.
> Placeholders in [BRACKETS] are filled from APPLICANT_PROFILE.md and the deployment records.

## Project name
BaseRelay Agent

## One-line description
An autonomous on-chain micro-task & settlement agent that converts routine AI-agent work into real,
verifiable transactions on Base — detect a trigger, execute on Base, record the txHash as proof.

## What have you built? (Project description)
BaseRelay Agent is a working prototype of the agentic transaction layer on Base. An agent watches
for a specific condition — a price threshold, a routine schedule, or a verified off-chain
micro-task — and automatically executes a real on-chain transaction on Base Sepolia through a
minimal settlement contract, `AgentSettlement`. Every execution (task type, payload hash, agent
address, and any micro-settlement amount) is stored on-chain and streamed into a public dashboard
with a direct BaseScan link, so anyone can verify each transaction independently.

The live demo is zero-friction: the page opens on a live feed of real contract events and real gas
metrics, and any reviewer can connect a wallet on Base Sepolia and press "Trigger Agent Tx Now" to
execute a genuine agent transaction through the contract in seconds.

## How does this contribute to Base?
Agentic activity is a structural source of on-chain growth: many agents × many routine tasks ×
24/7. Each BaseRelay agent generates continuous, organic, verifiable transactions on Base — the
kind of high-frequency, low-value traffic that is only economically viable because Base keeps a
transaction under $0.001 with ~2-second confirmation. BaseRelay gives agent builders a reusable
settlement primitive (execute + settle + prove in one contract), lowering the barrier for every
future agent to transact on Base instead of off-chain or on another network. Success is measured
in the most direct way possible: the on-chain counter `totalExecutions` on the contract itself.

## What is live today? (Links)
- Live demo (GitHub Pages): https://koceeyoo.github.io/baserelay-agent/
- Public repository: https://github.com/koceeyoo/baserelay-agent
- Contract on Base Sepolia (verified on BaseScan): https://sepolia.basescan.org/address/0xe5583d29442C32b286BA91E5200F159666F2ceA0
- Example agent transaction: https://sepolia.basescan.org/tx/0xc819e66f57960dc3ec7bf4ef8176199df39a96fe6a882712f412b4408ac65e04

## What will you build next with the grant?
1. A hosted relay so agents without their own funded wallet can execute via session keys /
   sponsored gas (paymaster), removing the last friction for agent transactions on Base.
2. A lightweight SDK (`@baserelay/agent`) so any agent framework can emit Base transactions with
   three lines of code.
3. Mainnet deployment of AgentSettlement and a public leaderboard of agent transaction volume.

## Team
[APPLICANT_NAME] — [ROLE], [COUNTRY]. [One or two sentences of background from APPLICANT_PROFILE.]

## Funding / track
[TRACK AND AMOUNT AS SELECTED ON THE OFFICIAL FORM]
