// Deploy AgentSettlement to Base Sepolia and record the deployment.
import { readFileSync, writeFileSync } from 'node:fs';
import { createWalletClient, createPublicClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia } from 'viem/chains';

const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const pk = env.match(/DEPLOYER_PRIVATE_KEY=(\S+)/)[1];
const artifact = JSON.parse(readFileSync(new URL('../src/contracts/AgentSettlement.json', import.meta.url), 'utf8'));

const RPC = 'https://base-sepolia-rpc.publicnode.com';
const account = privateKeyToAccount(pk);
const wallet = createWalletClient({ account, chain: baseSepolia, transport: http(RPC) });
const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC) });

const balance = await pub.getBalance({ address: account.address });
console.log('Deployer:', account.address, 'balance:', balance.toString(), 'wei');
if (balance === 0n) {
  console.error('ERROR: zero Base Sepolia ETH — fund the deployer from a faucet first.');
  process.exit(1);
}

const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode });
console.log('Deploy tx:', hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
console.log('Contract address:', receipt.contractAddress, 'status:', receipt.status);

const deployment = {
  chain: 'base-sepolia',
  chainId: baseSepolia.id,
  contractAddress: receipt.contractAddress,
  deployTxHash: hash,
  deployer: account.address,
  explorer: `https://sepolia.basescan.org/address/${receipt.contractAddress}`,
};
writeFileSync(new URL('../src/contracts/deployment.json', import.meta.url), JSON.stringify(deployment, null, 2));
console.log('Wrote src/contracts/deployment.json');
