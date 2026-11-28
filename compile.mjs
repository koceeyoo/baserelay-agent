// Compile AgentSettlement.sol with solc-js and emit ABI + bytecode artifacts.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import solc from 'solc';

const source = readFileSync(new URL('../contracts/AgentSettlement.sol', import.meta.url), 'utf8');

const input = {
  language: 'Solidity',
  sources: { 'AgentSettlement.sol': { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
if (output.errors) {
  for (const e of output.errors) {
    console.log(e.formattedMessage);
    if (e.severity === 'error') process.exit(1);
  }
}

const contract = output.contracts['AgentSettlement.sol']['AgentSettlement'];
const artifact = { abi: contract.abi, bytecode: '0x' + contract.evm.bytecode.object };

mkdirSync(new URL('../src/contracts/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/contracts/AgentSettlement.json', import.meta.url), JSON.stringify(artifact, null, 2));
console.log('Compiled OK. Bytecode bytes:', contract.evm.bytecode.object.length / 2);
