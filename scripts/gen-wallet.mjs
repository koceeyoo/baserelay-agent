// Generate a fresh dev wallet for Base Sepolia testnet deployment.
// Writes the key to .env (gitignored). Prints ONLY the public address.
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { writeFileSync, existsSync } from 'node:fs';

if (existsSync(new URL('../.env', import.meta.url))) {
  console.log('.env already exists — refusing to overwrite.');
  process.exit(0);
}
const pk = generatePrivateKey();
const account = privateKeyToAccount(pk);
writeFileSync(new URL('../.env', import.meta.url), `DEPLOYER_PRIVATE_KEY=${pk}\n`);
console.log('Deployer address:', account.address);
