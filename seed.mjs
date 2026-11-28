// Seed the deployed AgentSettlement contract with real agent transactions so
// the dashboard's live feed shows genuine Base Sepolia activity.
import { readFileSync } from 'node:fs';
import { createWalletClient, createPublicClient, http, keccak256, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia } from 'viem/chains';

const RPC = 'https://base-sepolia-rpc.publicnode.com';
const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const pk = env.match(/DEPLOYER_PRIVATE_KEY=(\S+)/)[1];
const artifact = JSON.parse(readFileSync(new URL('../src/contracts/AgentSettlement.json', import.meta.url), 'utf8'));
const deployment = JSON.parse(readFileSync(new URL('../src/contracts/deployment.json', import.meta.url), 'utf8'));
const contract = deployment.contractAddress;

const account = privateKeyToAccount(pk);
const wallet = createWalletClient({ account, chain: baseSepolia, transport: http(RPC) });
const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC) });

async function run(label, fn) {
  const hash = await fn();
  const receipt = await pub.waitForTransactionReceipt({ hash });
  console.log(label, 'tx:', hash, 'status:', receipt.status, 'gasUsed:', receipt.gasUsed.toString());
  return hash;
}

const payload = (tag) => keccak256(toHex(JSON.stringify({ tag, at: new Date().toISOString(), agent: 'baserelay-seed' })));

const txs = [];
txs.push(await run('PRICE_CHECK', () =>
  wallet.writeContract({ address: contract, abi: artifact.abi, functionName: 'executeTask', args: ['PRICE_CHECK', payload('price')] })));
txs.push(await run('SCHEDULED_JOB', () =>
  wallet.writeContract({ address: contract, abi: artifact.abi, functionName: 'executeTask', args: ['SCHEDULED_JOB', payload('cron')] })));
txs.push(await run('TASK_VERIFIED', () =>
  wallet.writeContract({ address: contract, abi: artifact.abi, functionName: 'executeTask', args: ['TASK_VERIFIED', payload('verify')] })));
txs.push(await run('MICRO_SETTLEMENT', () =>
  wallet.writeContract({
    address: contract,
    abi: artifact.abi,
    functionName: 'settleMicro',
    args: [account.address, 'MICRO_SETTLEMENT', payload('settle')],
    value: 100_000_000_000_000n, // 0.0001 ETH
  })));

const total = await pub.readContract({ address: contract, abi: artifact.abi, functionName: 'totalExecutions' });
console.log('totalExecutions on-chain:', total.toString());
console.log('Seed txs:', JSON.stringify(txs));
