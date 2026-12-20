#!/usr/bin/env node
// Zero dependencies (uses Node 20+ native fetch).
//
// Usage:
//   almoner discover (or `almoner auth`)
//   almoner authorize --amount 0.01 --tool example.fetch --agent $AGENT_ID
//   almoner settle --authorization $AUTH_TOKEN
//   almoner pay --amount 0.0250 --vendor example.fetch --agent $AGENT_ID
//   almoner refund --settlement $SETTLEMENT_ID [--reason "duplicate"]
//   almoner tools

function parseArgs(argv) {
  const [command = 'help', ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg?.startsWith('--')) {
      const key = arg.slice(2);
      const next = rest[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    }
  }
  return { command, flags };
}

function parseAmountUnits(raw) {
  const text = String(raw ?? '').trim();
  if (!text) throw new Error('--amount is required (e.g. 0.01 or 100)');
  const dollars = text.startsWith('$') || text.includes('.');
  const value = text.replace(/^\$/, '');
  const match = (dollars ? /^(\d+)(?:\.(\d{1,4}))?$/ : /^(\d+)$/).exec(value);
  if (!match) throw new Error('Invalid amount. Use whole units or USD with up to four decimals.');
  const units = dollars
    ? Number(match[1]) * 10_000 + Number((match[2] ?? '').padEnd(4, '0'))
    : Number(match[1]);
  if (!Number.isSafeInteger(units) || units <= 0 || units > 2_147_483_647) {
    throw new Error('Amount must be between 1 and 2147483647 smallest billable units.');
  }
  return units;
}

function formatUsd(units) {
  if (!Number.isSafeInteger(units) || units < 0)
    throw new Error('Invalid wallet amount in discovery response.');
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: units % 100 ? 4 : 2,
    maximumFractionDigits: 4,
  }).format(units / 10_000);
}

function printWalletLimits(result) {
  const lines = [
    ['Agent', result.identity],
    ['Wallet', result.frozen ? 'Frozen' : 'Active'],
    ['Effective daily cap', formatUsd(result.cap.daily)],
    ['General per-task cap', formatUsd(result.cap.perTask)],
    ['Wallet budget remaining', formatUsd(result.remaining)],
  ];
  for (const tool of result.policy.tools) {
    lines.push([
      tool.tool,
      [formatUsd(tool.perCall), 'per call;', formatUsd(tool.remaining), 'remaining'].join(' '),
    ]);
  }
  process.stdout.write(`${lines.map(([label, value]) => [label, value].join(': ')).join('\n')}\n`);
}
function printHelp() {
  process.stdout.write(
    [
      'almoner — programmable spending rails CLI for autonomous AI agents',
      '',
      'Usage:',
      '  almoner discover [--json | --human] | auth [--json | --human]',
      '  almoner authorize --amount <usd|units> --tool <vendor> [--agent <agt_...>] [--purpose <text>] [--idempotency-key <key>]',
      '  almoner settle --authorization <az_...> [--tool <vendor>] [--amount <usd|units>]',
      '  almoner pay --amount <usd|units> --vendor <vendor> [--agent <agt_...>] [--purpose <text>] [--idempotency-key <key>]',
      '  almoner refund --settlement <st_...> [--reason <text>]',
      '  almoner compute-quote --max-seconds <seconds>',
      '  almoner compute-reserve --quote <quote>',
      '  almoner compute-settle --authorization <az_...> --used-seconds <seconds>',
      '  almoner tools',
      '',
      'Discover shows dollar amounts in a terminal and emits JSON when piped.',
      '',
      'Environment:',
      '  ALMONER_KEY        Agent bearer API key (almoner_...)',
      '  ALMONER_AGENT_ID   Default agent ID (agt_...)',
      '  ALMONER_URL        Base URL (default: http://localhost:3000)',
      '',
    ].join('\n'),
  );
}

async function callMcp(baseUrl, apiKey, method, params) {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/mcp`;
  const headers = { 'content-type': 'application/json' };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method,
      ...(params ? { params } : {}),
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.error) {
    const msg = json?.error?.message ?? `HTTP ${res.status}`;
    const reason = json?.error?.data?.reason ? ` (${json.error.data.reason})` : '';
    throw new Error(`${msg}${reason}`);
  }
  if (!json || typeof json !== 'object' || !('result' in json)) {
    throw new Error('Invalid Almoner RPC response.');
  }
  if (!json || typeof json !== 'object' || !('result' in json)) {
    throw new Error('Invalid Almoner RPC response.');
  }
  return json.result;
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (command === 'help' || command === '--help' || command === '-h' || flags.help) {
    printHelp();
    return;
  }

  const baseUrl = String(flags.url || process.env.ALMONER_URL || 'http://localhost:3000');
  const apiKey = String(flags.key || process.env.ALMONER_KEY || '');
  const agentId = String(flags.agent || process.env.ALMONER_AGENT_ID || '');

  if (command === 'tools') {
    const result = await callMcp(baseUrl, '', 'tools/list');
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (!apiKey) {
    throw new Error('Missing ALMONER_KEY (set env var or pass --key almoner_...).');
  }

  if (
    command === 'compute-quote' ||
    command === 'compute-reserve' ||
    command === 'compute-settle'
  ) {
    const secondsFlag = command === 'compute-quote' ? '--max-seconds' : '--used-seconds';
    function parseSeconds() {
      const flag = String(flags[secondsFlag.slice(2)] ?? '');
      const value = Number(flag);
      if (!/^\d+$/.test(flag) || value < 1 || value > 3600)
        throw new Error(`${secondsFlag} must be between 1 and 3600 whole seconds.`);
      return value;
    }
    function required(name) {
      if (typeof flags[name] !== 'string' || !flags[name])
        throw new Error(`--${name} is required.`);
      return flags[name];
    }
    const args =
      command === 'compute-quote'
        ? { maxSeconds: parseSeconds() }
        : command === 'compute-reserve'
          ? { quote: required('quote') }
          : { authorization: required('authorization'), usedSeconds: parseSeconds() };
    const result = await callMcp(baseUrl, apiKey, command.replace('-', '_'), args);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === 'discover' || command === 'auth') {
    const result = await callMcp(baseUrl, apiKey, 'discover');
    if (flags.human && flags.json) throw new Error('Choose --human or --json, not both.');
    if (!flags.json && (flags.human || process.stdout.isTTY)) {
      printWalletLimits(result);
      return;
    }
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === 'authorize') {
    const tool = String(flags.tool || flags.vendor || '');
    if (!tool) throw new Error('--tool (or --vendor) is required.');
    if (!agentId) throw new Error('--agent (or ALMONER_AGENT_ID) is required.');
    const result = await callMcp(baseUrl, apiKey, 'authorize', {
      agent: agentId,
      tool,
      amount: parseAmountUnits(flags.amount),
      currency: 'USD',
      ...(flags.purpose ? { purpose: String(flags.purpose) } : {}),
      ...(flags['idempotency-key'] ? { idempotencyKey: String(flags['idempotency-key']) } : {}),
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === 'settle') {
    const authorization = String(flags.authorization || '');
    if (!authorization) throw new Error('--authorization is required.');
    const result = await callMcp(baseUrl, apiKey, 'settle', {
      authorization,
      ...(flags.tool || flags.vendor ? { tool: String(flags.tool || flags.vendor) } : {}),
      ...(flags.amount ? { amount: parseAmountUnits(flags.amount) } : {}),
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === 'pay') {
    const vendor = String(flags.vendor || flags.tool || '');
    if (!vendor) throw new Error('--vendor (or --tool) is required.');
    if (!agentId) throw new Error('--agent (or ALMONER_AGENT_ID) is required.');
    const amountUnits = parseAmountUnits(flags.amount);
    const auth = await callMcp(baseUrl, apiKey, 'authorize', {
      agent: agentId,
      tool: vendor,
      amount: amountUnits,
      currency: 'USD',
      ...(flags.purpose ? { purpose: String(flags.purpose) } : {}),
      ...(flags['idempotency-key'] ? { idempotencyKey: String(flags['idempotency-key']) } : {}),
    });
    const settled = await callMcp(baseUrl, apiKey, 'settle', {
      authorization: auth.authorization,
      tool: vendor,
      amount: amountUnits,
    });
    process.stdout.write(
      `${JSON.stringify({ decision: auth.decision, authorization: auth.authorization, ...settled }, null, 2)}\n`,
    );
    return;
  }

  if (command === 'refund') {
    const settlement = String(flags.settlement || '');
    if (!settlement) throw new Error('--settlement is required.');
    const result = await callMcp(baseUrl, apiKey, 'refund', {
      settlement,
      ...(flags.reason ? { reason: String(flags.reason) } : {}),
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  throw new Error(`Unknown command "${command}". Run \`almoner --help\` for usage.`);
}

main().catch((err) => {
  process.stderr.write(`almoner error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
