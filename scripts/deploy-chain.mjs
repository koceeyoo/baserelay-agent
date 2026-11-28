// Deploy AgentSettlement to one of the BaseRelay target chains, seed it with
// the standard 4 agent transactions, verify on Sourcify (best effort), and
// record the result in src/contracts/deployments.json.
//
// Usage: node scripts/deploy-chain.mjs <bsc-testnet|ink-sepolia|celo-sepolia|base-sepolia> [--no-seed]
import { readFileSync, writeFileSync } from 'node:fs';
import { createWalletClient, createPublicClient, http, keccak256, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia, bscTestnet, opBNBTestnet, inkSepolia, celoSepolia } from 'viem/chains';

const CHAINS = {
  'base-sepolia': { chain: baseSepolia, rpc: 'https://base-sepolia-rpc.publicnode.com' },
  'bsc-testnet': { chain: bscTestnet, rpc: 'https://bsc-testnet-rpc.publicnode.com' },
  'opbnb-testnet': { chain: opBNBTestnet, rpc: 'https://opbnb-testnet-rpc.publicnode.com' },
  'ink-sepolia': { chain: inkSepolia, rpc: 'https://rpc-gel-sepolia.inkonchain.com' },
  'celo-sepolia': { chain: celoSepolia, rpc: 'https://forno.celo-sepolia.celo-testnet.org' },
};

const key = process.argv[2];
const noSeed = process.argv.includes('--no-seed');
if (!CHAINS[key]) {
  console.error('Usage: node scripts/deploy-chain.mjs <' + Object.keys(CHAINS).join('|') + '> [--no-seed]');
  process.exit(1);
}
const { chain, rpc } = CHAINS[key];

const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const pk = env.match(/DEPLOYER_PRIVATE_KEY=(\S+)/)[1];
const artifact = JSON.parse(readFileSync(new URL('../src/contracts/AgentSettlement.json', import.meta.url), 'utf8'));
const deploymentsPath = new URL('../src/contracts/deployments.json', import.meta.url);
const deployments = JSON.parse(readFileSync(deploymentsPath, 'utf8'));
const entry = deployments.deployments.find((d) => d.key === key);
if (!entry) { console.error('No deployments.json entry for', key); process.exit(1); }
if (entry.contractAddress) { console.error('Already deployed for', key, 'at', entry.contractAddress, '— refusing to redeploy.'); process.exit(1); }

const account = privateKeyToAccount(pk);
const wallet = createWalletClient({ account, chain, transport: http(rpc) });
const pub = createPublicClient({ chain, transport: http(rpc) });

const balance = await pub.getBalance({ address: account.address });
console.log(`[${key}] Deployer:`, account.address, 'balance:', balance.toString(), 'wei');
if (balance === 0n) {
  console.error(`ERROR: zero balance on ${key} — fund the deployer from a faucet first.`);
  process.exit(2);
}

const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode });
console.log('Deploy tx:', hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
console.log('Contract address:', receipt.contractAddress, 'status:', receipt.status, 'block:', receipt.blockNumber.toString());
if (receipt.status !== 'success' || !receipt.contractAddress) { console.error('Deploy failed'); process.exit(1); }

entry.contractAddress = receipt.contractAddress;
entry.deployTxHash = hash;
entry.deployBlock = Number(receipt.blockNumber);
entry.deployer = account.address;
writeFileSync(deploymentsPath, JSON.stringify(deployments, null, 2) + '\n');
console.log('Updated deployments.json for', key);

if (!noSeed) {
  const payload = (taskType) => keccak256(toHex(JSON.stringify({ taskType, seeded: true, at: 'seed', chain: key })));
  const send = async (fn, args, value) => {
    const h = await wallet.writeContract({ address: receipt.contractAddress, abi: artifact.abi, functionName: fn, args, value });
    const r = await pub.waitForTransactionReceipt({ hash: h });
    console.log(fn, args[0] ?? args[1], '->', h, r.status, 'gas', r.gasUsed.toString());
    return h;
  };
  await send('executeTask', ['PRICE_CHECK', payload('PRICE_CHECK')]);
  await send('executeTask', ['SCHEDULED_JOB', payload('SCHEDULED_JOB')]);
  await send('executeTask', ['TASK_VERIFIED', payload('TASK_VERIFIED')]);
  await send('settleMicro', [account.address, 'MICRO_SETTLEMENT', payload('MICRO_SETTLEMENT')], 100_000_000_000_000n);
  const total = await pub.readContract({ address: receipt.contractAddress, abi: artifact.abi, functionName: 'totalExecutions' });
  console.log('totalExecutions on-chain:', total.toString());
}

// Best-effort Sourcify verification (v2 API). Never fails the deploy.
try {
  const source = readFileSync(new URL('../contracts/AgentSettlement.sol', import.meta.url), 'utf8');
  const stdJsonInput = {
    language: 'Solidity',
    sources: { 'contracts/AgentSettlement.sol': { content: source } },
    settings: { optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode'] } } },
  };
  const res = await fetch(`https://sourcify.dev/server/v2/verify/${chain.id}/${receipt.contractAddress}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      stdJsonInput,
      compilerVersion: '0.8.39+commit.ce47f2c8',
      contractIdentifier: 'contracts/AgentSettlement.sol:AgentSettlement',
    }),
  });
  const body = await res.text();
  console.log('Sourcify verify:', res.status, body.slice(0, 300));
} catch (e) {
  console.log('Sourcify verify skipped/failed:', e.message);
}
console.log('DONE', key, receipt.contractAddress);
