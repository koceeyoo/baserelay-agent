import { useEffect, useMemo, useState } from 'react';
import {
  WagmiProvider,
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
} from 'wagmi';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  createPublicClient,
  defineChain,
  http,
  formatEther,
  keccak256,
  toHex,
  type Address,
  type Abi,
  type PublicClient,
} from 'viem';
import { wagmiConfig } from './lib/wagmi';
import artifact from './contracts/AgentSettlement.json';
import deploymentsData from './contracts/deployments.json';

const queryClient = new QueryClient();
const abi = artifact.abi as unknown as Abi;

type ChainId = 84532 | 97 | 5611 | 763373 | 11142220;

type Deployment = {
  key: string;
  label: string;
  grantTarget: string;
  chainId: ChainId;
  rpc: string;
  explorer: string;
  explorerName: string;
  nativeSymbol: string;
  refUsd: number;
  contractAddress: string | null;
  deployTxHash: string | null;
  deployBlock: number | null;
  deployer: string | null;
};

const DEPLOYMENTS = deploymentsData.deployments as Deployment[];

/* Read clients are built per deployment (public RPCs reject wide log scans on
   some endpoints, so each chain uses the RPC recorded in deployments.json). */
const clientCache = new Map<string, PublicClient>();
function clientFor(dep: Deployment): PublicClient {
  const cached = clientCache.get(dep.key);
  if (cached) return cached;
  const chain = defineChain({
    id: dep.chainId,
    name: dep.label,
    nativeCurrency: { name: dep.nativeSymbol, symbol: dep.nativeSymbol, decimals: 18 },
    rpcUrls: { default: { http: [dep.rpc] } },
  });
  const client = createPublicClient({ chain, transport: http(dep.rpc) });
  clientCache.set(dep.key, client);
  return client;
}

function shortAddr(a?: string | null) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—';
}
function shortHash(h?: string | null) {
  return h ? `${h.slice(0, 10)}…${h.slice(-6)}` : '—';
}
function timeAgo(tsSec: number) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - tsSec));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/* ---------------- Live on-chain feed (real contract events) ---------------- */

type FeedItem = {
  taskId: bigint;
  agent: string;
  taskType: string;
  amount: bigint;
  timestamp: bigint;
  txHash: string;
  gasCostNative?: number;
};

function useAgentFeed(dep: Deployment) {
  const contractAddress = (dep.contractAddress ?? undefined) as Address | undefined;
  return useQuery({
    queryKey: ['agent-feed', dep.key, dep.contractAddress],
    enabled: !!contractAddress,
    refetchInterval: 12_000,
    queryFn: async (): Promise<FeedItem[]> => {
      const client = clientFor(dep);
      const latest = await client.getBlockNumber();
      // Scan from the deployment block in 10k-block chunks: several public
      // RPCs reject wide eth_getLogs ranges, which used to stall this feed.
      const start =
        dep.deployBlock != null
          ? BigInt(dep.deployBlock)
          : latest > 50_000n
            ? latest - 50_000n
            : 0n;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const logs: any[] = [];
      for (let from = start; from <= latest; from += 10_000n) {
        const to = from + 9_999n > latest ? latest : from + 9_999n;
        const chunk = await client.getContractEvents({
          address: contractAddress!,
          abi,
          eventName: 'TaskExecuted',
          fromBlock: from,
          toBlock: to,
        });
        logs.push(...chunk);
      }
      type TaskArgs = { taskId: bigint; agent: string; taskType: string; amount: bigint; timestamp: bigint };
      const items: FeedItem[] = logs
        .map((l) => {
          const a = l.args as unknown as TaskArgs;
          return {
            taskId: a.taskId,
            agent: a.agent,
            taskType: a.taskType,
            amount: a.amount ?? 0n,
            timestamp: a.timestamp,
            txHash: l.transactionHash as string,
          };
        })
        .sort((a, b) => Number(b.taskId - a.taskId))
        .slice(0, 12);
      // Enrich the newest few with real gas costs from receipts.
      await Promise.all(
        items.slice(0, 6).map(async (it) => {
          try {
            const r = await client.getTransactionReceipt({ hash: it.txHash as `0x${string}` });
            const costWei = r.gasUsed * r.effectiveGasPrice;
            it.gasCostNative = Number(costWei) / 1e18;
          } catch {
            /* receipt may lag; ignore */
          }
        }),
      );
      return items;
    },
  });
}

/* ---------------- Simulated trigger monitor (off-chain agent brain) ---------------- */

const TRIGGERS = [
  { name: 'ETH/USD price threshold', detail: 'fires when ETH crosses the band edge', task: 'PRICE_CHECK' },
  { name: 'Routine schedule', detail: 'cron-style heartbeat task, every cycle', task: 'SCHEDULED_JOB' },
  { name: 'Micro-task verification', detail: 'off-chain proof verified, ready to settle', task: 'TASK_VERIFIED' },
] as const;

function useSimulatedTriggers() {
  const [active, setActive] = useState(0);
  const [ethPrice, setEthPrice] = useState(3241.18);
  useEffect(() => {
    const id = setInterval(() => {
      setActive((a) => (a + 1) % TRIGGERS.length);
      setEthPrice((p) => Math.max(500, p + (Math.random() - 0.48) * 14));
    }, 4000);
    return () => clearInterval(id);
  }, []);
  return { active, ethPrice };
}

/* ---------------- Trigger panel: real on-chain execution ---------------- */

function TriggerPanel({ dep, onExecuted }: { dep: Deployment; onExecuted: () => void }) {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { active, ethPrice } = useSimulatedTriggers();
  const trigger = TRIGGERS[active];

  const contractAddress = (dep.contractAddress ?? undefined) as Address | undefined;
  const treasury = (dep.deployer ?? undefined) as Address | undefined;

  const { writeContractAsync, isPending: signing } = useWriteContract();
  const [pendingHash, setPendingHash] = useState<string | undefined>();
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');

  const { isLoading: confirming, isSuccess: confirmed } = useWaitForTransactionReceipt({
    hash: pendingHash as `0x${string}` | undefined,
    chainId: dep.chainId,
  });

  useEffect(() => {
    if (confirmed && pendingHash) {
      setStatus(`Confirmed on ${dep.label}`);
      onExecuted();
    }
  }, [confirmed, pendingHash, onExecuted, dep.label]);

  // Reset transient state when the visitor switches chains.
  useEffect(() => {
    setPendingHash(undefined);
    setStatus('');
    setError('');
  }, [dep.key]);

  async function runTask(mode: 'execute' | 'settle') {
    setError('');
    setStatus('');
    setPendingHash(undefined);
    if (!contractAddress) return;
    const taskType = mode === 'settle' ? 'MICRO_SETTLEMENT' : trigger.task;
    const payloadHash = keccak256(
      toHex(JSON.stringify({ taskType, ethPrice: ethPrice.toFixed(2), at: Date.now(), agent: address })),
    );
    try {
      const hash =
        mode === 'settle'
          ? await writeContractAsync({
              address: contractAddress,
              abi,
              functionName: 'settleMicro',
              args: [treasury!, taskType, payloadHash],
              value: 100_000_000_000_000n, // 0.0001 native micro-settlement
              chainId: dep.chainId,
            })
          : await writeContractAsync({
              address: contractAddress,
              abi,
              functionName: 'executeTask',
              args: [taskType, payloadHash],
              chainId: dep.chainId,
            });
      setPendingHash(hash);
      setStatus('Transaction submitted — waiting for confirmation…');
    } catch (e) {
      setError(e instanceof Error ? e.message.split('\n')[0] : 'Transaction rejected');
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-wide text-zinc-300 uppercase">Agent Trigger Monitor</h2>
        <span className="flex items-center gap-2 text-xs text-emerald-400">
          <span className="live-dot inline-block h-2 w-2 rounded-full bg-emerald-400" /> LIVE SIMULATION
        </span>
      </div>

      <div className="mt-4 space-y-2">
        {TRIGGERS.map((t, i) => (
          <div
            key={t.name}
            className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors ${
              i === active ? 'border-base-blue/60 bg-base-blue/10 text-zinc-100' : 'border-line text-zinc-400'
            }`}
          >
            <span>
              <span className="font-medium">{t.name}</span>
              <span className="block text-xs text-zinc-500">{t.detail}</span>
            </span>
            {i === active && <span className="text-xs font-semibold text-base-blue">CONDITION MET</span>}
          </div>
        ))}
      </div>

      <p className="mt-3 font-mono text-xs text-zinc-500">
        ETH/USD (simulated feed): <span className="text-zinc-300">${ethPrice.toFixed(2)}</span>
      </p>

      {!contractAddress ? (
        <p className="mt-5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
          Settlement contract is being deployed to {dep.label} — the live feed and trigger will activate
          automatically once the deployment lands.
        </p>
      ) : !isConnected ? (
        <button
          onClick={() => connect({ connector: connectors[0], chainId: dep.chainId })}
          disabled={connecting}
          className="mt-5 w-full rounded-xl bg-base-blue px-4 py-3 font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
        >
          {connecting ? 'Connecting…' : `Connect Wallet (${dep.label}) to Trigger`}
        </button>
      ) : (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => runTask('execute')}
              disabled={signing || confirming}
              className="flex-1 rounded-xl bg-base-blue px-4 py-3 font-semibold whitespace-nowrap text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {signing || confirming ? 'Executing…' : '⚡ Trigger Agent Tx Now'}
            </button>
            <button
              onClick={() => runTask('settle')}
              disabled={signing || confirming || !treasury}
              title={`Sends a real 0.0001 ${dep.nativeSymbol} micro-settlement through the contract`}
              className="flex-1 rounded-xl border border-base-blue/60 px-4 py-3 font-semibold whitespace-nowrap text-zinc-100 transition hover:bg-base-blue/10 disabled:opacity-50"
            >
              Settle Micro · 0.0001 {dep.nativeSymbol}
            </button>
          </div>
          <p className="text-xs text-zinc-500">
            Connected as {shortAddr(address)} · network: {dep.label}.{' '}
            <button onClick={() => disconnect()} className="underline underline-offset-2 hover:text-zinc-300">
              Disconnect
            </button>{' '}
            · Need test tokens? Use the {dep.label} faucet.
          </p>
        </div>
      )}

      {pendingHash && (
        <p className="mt-3 text-sm">
          <span className={confirmed ? 'text-emerald-400' : 'text-amber-300'}>{status}</span>{' '}
          <a
            className="font-mono text-xs text-base-blue underline underline-offset-2"
            href={`${dep.explorer}/tx/${pendingHash}`}
            target="_blank"
            rel="noreferrer"
          >
            {shortHash(pendingHash)} on {dep.explorerName} ↗
          </a>
        </p>
      )}
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </section>
  );
}

/* ---------------- Dashboard ---------------- */

function Dashboard() {
  const [selectedKey, setSelectedKey] = useState(DEPLOYMENTS[0].key);
  const dep = DEPLOYMENTS.find((d) => d.key === selectedKey) ?? DEPLOYMENTS[0];
  const contractAddress = (dep.contractAddress ?? undefined) as Address | undefined;

  const feed = useAgentFeed(dep);
  const [feedKey, setFeedKey] = useState(0);

  const { data: totalExec } = useReadContract({
    address: contractAddress,
    abi,
    functionName: 'totalExecutions',
    chainId: dep.chainId,
    query: { enabled: !!contractAddress, refetchInterval: 12_000 },
  });
  const { data: totalSettled } = useReadContract({
    address: contractAddress,
    abi,
    functionName: 'totalSettledWei',
    chainId: dep.chainId,
    query: { enabled: !!contractAddress, refetchInterval: 12_000 },
  });
  const totalExecBn = typeof totalExec === 'bigint' ? totalExec : null;
  const totalSettledBn = typeof totalSettled === 'bigint' ? totalSettled : null;

  const avgGas = useMemo(() => {
    const costs = (feed.data ?? []).map((i) => i.gasCostNative).filter((c): c is number => typeof c === 'number');
    if (!costs.length) return undefined;
    return costs.reduce((a, b) => a + b, 0) / costs.length;
  }, [feed.data]);

  // Indicative USD conversion at a labelled reference price per native token.
  const avgUsd = avgGas !== undefined ? avgGas * dep.refUsd : undefined;

  return (
    <div className="min-h-screen bg-ink text-zinc-100">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-base-blue text-lg font-black text-white">
              B
            </div>
            <div>
              <h1 className="text-lg leading-tight font-bold">BaseRelay Agent</h1>
              <p className="text-xs text-zinc-400">Autonomous On-Chain Micro-Task &amp; Settlement Agent</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-full border border-line px-3 py-1 text-zinc-300">Network: {dep.label}</span>
            {contractAddress ? (
              <a
                className="rounded-full border border-line px-3 py-1 text-base-blue hover:bg-panel"
                href={`${dep.explorer}/address/${contractAddress}`}
                target="_blank"
                rel="noreferrer"
              >
                Contract {shortAddr(contractAddress)} ↗
              </a>
            ) : (
              <span className="rounded-full border border-line px-3 py-1 text-amber-300">Contract deploying…</span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">
          BaseRelay turns routine agent work — price checks, scheduled jobs, verified micro-tasks — into{' '}
          <span className="text-zinc-200">real, verifiable on-chain transactions</span>. One straight line:{' '}
          <span className="text-zinc-200">detect a condition → execute on-chain → record the proof</span>. The
          same agent now runs on <span className="text-zinc-200">Base, opBNB, Ink and Celo</span> — pick a
          network below; every feed, metric and trigger follows it.
        </p>

        {/* Chain selector */}
        <div className="mt-5 flex flex-wrap gap-2">
          {DEPLOYMENTS.map((d) => (
            <button
              key={d.key}
              onClick={() => setSelectedKey(d.key)}
              className={`rounded-full border px-3 py-1.5 text-xs transition ${
                d.key === dep.key
                  ? 'border-base-blue bg-base-blue/15 text-zinc-100'
                  : 'border-line text-zinc-400 hover:bg-panel hover:text-zinc-200'
              }`}
            >
              <span
                className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                  d.contractAddress ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {d.label}
              <span className="ml-1.5 text-zinc-500">{d.contractAddress ? 'live' : 'deploying'}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Grant target on {dep.label}: <span className="text-zinc-300">{dep.grantTarget}</span>
        </p>

        {/* Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-panel p-4">
            <p className="text-xs tracking-wide text-zinc-500 uppercase">Total Agent Tx Executed</p>
            <p className="mt-1 text-3xl font-bold">{totalExecBn != null ? totalExecBn.toString() : '—'}</p>
            <p className="text-xs text-zinc-500">recorded on-chain, all agents</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-4">
            <p className="text-xs tracking-wide text-zinc-500 uppercase">Total Settled</p>
            <p className="mt-1 text-3xl font-bold">
              {totalSettledBn != null ? `${Number(formatEther(totalSettledBn)).toFixed(5)} ${dep.nativeSymbol === 'ETH' ? 'Ξ' : dep.nativeSymbol}` : '—'}
            </p>
            <p className="text-xs text-zinc-500">micro-settlements via contract</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-4">
            <p className="text-xs tracking-wide text-zinc-500 uppercase">Avg Gas Cost / Tx</p>
            <p className="mt-1 text-3xl font-bold">
              {avgUsd !== undefined ? `$${avgUsd < 0.001 ? '<0.001' : avgUsd.toFixed(4)}` : '—'}
            </p>
            <p className="text-xs text-zinc-500">
              {avgGas !== undefined
                ? `from real receipts · ${avgGas.toExponential(2)} ${dep.nativeSymbol} · ref $${dep.refUsd}`
                : 'from real transaction receipts'}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-4">
            <p className="text-xs tracking-wide text-zinc-500 uppercase">Settlement Contract</p>
            <p className="mt-1 font-mono text-sm break-all text-zinc-200">
              {contractAddress ?? `deploying to ${dep.label}…`}
            </p>
            {contractAddress && (
              <a
                className="text-xs text-base-blue underline underline-offset-2"
                href={`${dep.explorer}/address/${contractAddress}`}
                target="_blank"
                rel="noreferrer"
              >
                View on {dep.explorerName} ↗
              </a>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <TriggerPanel
              dep={dep}
              onExecuted={() => {
                setFeedKey((k) => k + 1);
                feed.refetch();
              }}
            />
            <section className="mt-6 rounded-2xl border border-line bg-panel p-5 text-sm leading-relaxed text-zinc-400">
              <h2 className="text-sm font-semibold tracking-wide text-zinc-300 uppercase">How it works</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>
                  <span className="text-zinc-200">Detect</span> — the agent watches a trigger: a price
                  threshold, a routine schedule, or a verified micro-task.
                </li>
                <li>
                  <span className="text-zinc-200">Execute</span> — it calls{' '}
                  <code className="font-mono text-xs text-zinc-200">executeTask</code> /{' '}
                  <code className="font-mono text-xs text-zinc-200">settleMicro</code> on the AgentSettlement
                  contract: a real transaction on {dep.label}.
                </li>
                <li>
                  <span className="text-zinc-200">Prove</span> — the execution, its payload hash and any
                  micro-settlement are stored on-chain and stream into the live feed with an explorer link.
                </li>
              </ol>
            </section>
          </div>

          {/* Live feed */}
          <section className="rounded-2xl border border-line bg-panel p-5 lg:col-span-3" key={`${dep.key}-${feedKey}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-zinc-300 uppercase">
                Live Agent Transactions
              </h2>
              <span className="flex items-center gap-2 text-xs text-emerald-400">
                <span className="live-dot inline-block h-2 w-2 rounded-full bg-emerald-400" />{' '}
                {dep.label.toUpperCase()}
              </span>
            </div>
            <div className="mt-4 space-y-2">
              {!contractAddress && <p className="text-sm text-zinc-500">Waiting for contract deployment…</p>}
              {contractAddress && feed.isLoading && <p className="text-sm text-zinc-500">Loading on-chain events…</p>}
              {contractAddress && feed.isError && (
                <p className="text-sm text-amber-300">
                  The public RPC is slow right now — the feed retries automatically every 12 seconds.
                </p>
              )}
              {contractAddress && feed.data && feed.data.length === 0 && (
                <p className="text-sm text-zinc-500">
                  No executions yet — be the first agent: connect a wallet and trigger a transaction.
                </p>
              )}
              {(feed.data ?? []).map((it) => (
                <div
                  key={`${it.txHash}-${it.taskId.toString()}`}
                  className="feed-row flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-md bg-base-blue/15 px-2 py-1 font-mono text-xs text-base-blue">
                      #{it.taskId.toString()}
                    </span>
                    <div>
                      <p className="font-medium text-zinc-100">{it.taskType}</p>
                      <p className="text-xs text-zinc-500">
                        agent {shortAddr(it.agent)} · {timeAgo(Number(it.timestamp))}
                        {it.amount > 0n ? ` · settled ${formatEther(it.amount)} ${dep.nativeSymbol}` : ''}
                        {it.gasCostNative !== undefined
                          ? ` · gas ${it.gasCostNative.toExponential(2)} ${dep.nativeSymbol}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <a
                    className="font-mono text-xs text-base-blue underline underline-offset-2"
                    href={`${dep.explorer}/tx/${it.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {shortHash(it.txHash)} ↗
                  </a>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-zinc-600">
              Feed reads TaskExecuted events directly from the AgentSettlement contract on {dep.label} —
              nothing here is mocked; every row is a real transaction.
            </p>
          </section>
        </div>

        <footer className="mt-10 border-t border-line pt-4 pb-8 text-xs text-zinc-600">
          BaseRelay Agent — one agent, four networks: Base, opBNB (BNB Chain), Ink and Celo. Built with Vite + React +
          viem/wagmi. Active contract:{' '}
          {contractAddress ? (
            <a className="text-base-blue underline underline-offset-2" href={`${dep.explorer}/address/${contractAddress}`} target="_blank" rel="noreferrer">
              {contractAddress}
            </a>
          ) : (
            'pending deployment'
          )}{' '}
          on {dep.label} (chain {dep.chainId}).
        </footer>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <Dashboard />
      </QueryClientProvider>
    </WagmiProvider>
  );
}
