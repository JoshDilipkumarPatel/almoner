// @vitest-environment node
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

it('displays discovery limits as dollars without altering default JSON', async () => {
  const result = {
    identity: 'agt_example',
    frozen: false,
    cap: { daily: 1_000_000, perTask: 50_000 },
    remaining: 999_600,
    policy: {
      tools: [{ tool: 'sandbox.compute', perCall: 10_500, remaining: 49_600 }],
    },
  };
  const server = createServer((_req, res) => res.end(JSON.stringify({ result })));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test address');
    const args = [
      'bin/almoner.mjs',
      'discover',
      '--url',
      `http://127.0.0.1:${address.port}`,
      '--key',
      'test-only',
    ];
    const run = promisify(execFile);
    const plain = await run(process.execPath, args, { timeout: 3000 });
    expect(JSON.parse(plain.stdout)).toEqual(result);
    const human = await run(process.execPath, [...args, '--human'], { timeout: 3000 });
    const tty = [
      '--import',
      'data:text/javascript,Object.defineProperty(process.stdout,%22isTTY%22,{value:true})',
    ];
    const interactive = await run(process.execPath, [...tty, ...args], { timeout: 3000 });
    expect(interactive.stdout).toEqual(human.stdout);
    const forcedJson = await run(process.execPath, [...tty, ...args, '--json'], { timeout: 3000 });
    expect(JSON.parse(forcedJson.stdout)).toEqual(result);
    expect(human.stdout).toContain('Effective daily cap: $100.00');
    expect(human.stdout).toContain('General per-task cap: $5.00');
    expect(human.stdout).toContain('sandbox.compute: $1.05 per call; $4.96 remaining');
  } finally {
    server.close();
  }
});
