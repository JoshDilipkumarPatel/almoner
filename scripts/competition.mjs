import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const host = '127.0.0.1';
const name = ['almoner-competition', randomBytes(5).toString('hex')].join('-');
const scratchPassword = randomBytes(18).toString('hex');
const dbName = 'almoner_competition';
let app;
let started = false;
let stopping = false;

function docker(args) {
  return execFileSync('docker', args, { encoding: 'utf8', timeout: 120_000 }).trim();
}

async function freePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, host, resolve);
  });
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function stop() {
  if (stopping) return;
  stopping = true;
  if (app?.pid && process.platform === 'win32') {
    try {
      execFileSync('taskkill.exe', ['/pid', String(app.pid), '/t', '/f'], { stdio: 'ignore' });
    } catch {}
  } else {
    app?.kill();
  }
  if (started) {
    try {
      docker(['stop', '-t', '2', name]);
    } catch {
      // The disposable container may already have exited.
    }
  }
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
process.once('exit', stop);

async function verifyCompetition(origin) {
  const request = (path, init) =>
    fetch(origin + path, { signal: AbortSignal.timeout(8000), ...init });
  let ready = false;
  for (let i = 0; i < 35; i++) {
    try {
      if ((await request('/health')).ok) {
        ready = true;
        break;
      }
    } catch {
      // Local server can still be compiling the health endpoint.
    }
    await setTimeout(400);
  }
  assert.equal(ready, true, 'local app should be ready');
  const page = await request('/signup');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Competition sandbox/);
  const email = ['jury-check-', randomBytes(5).toString('hex'), '@example.invalid'].join('');
  function submit(path, data, cookie) {
    return request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(data),
    });
  }
  const account = await submit('/api/auth/sign-up/email', {
    name: 'Competition fixture',
    email,
    password: randomBytes(18).toString('hex'),
  });
  assert.equal(account.status, 200, 'competition signup');
  const cookie = account.headers
    .getSetCookie()
    .map((part) => part.split(';')[0])
    .join('; ');
  assert.match(cookie, /session_token/, 'sandbox signup should return a session without an email');
  const agent = await submit('/api/agents', {}, cookie);
  assert.equal(agent.status, 201, 'create a wallet');
  const { apiKey } = await agent.json();
  const vendor = await submit(
    '/api/allowlist',
    { name: 'sandbox.compute', dailyCap: 500, perCallCap: 105 },
    cookie,
  );
  assert.equal(vendor.status, 201, 'add the sandbox vendor');
  const cli = async (...args) => {
    const { stdout } = await run(process.execPath, ['bin/almoner.mjs', ...args], {
      env: { ...process.env, ALMONER_URL: origin, ALMONER_KEY: apiKey },
      timeout: 20_000,
    });
    return JSON.parse(stdout);
  };
  assert.ok((await cli('discover', '--json')).policy.allowlist.includes('sandbox.compute'));
  const q = await cli('compute-quote', '--max-seconds', '90');
  assert.equal(q.maxChargeUnits, 900);
  const h = await cli('compute-reserve', '--quote', q.quote);
  const receipt = await cli(
    'compute-settle',
    '--authorization',
    h.authorization,
    '--used-seconds',
    '40',
  );
  assert.equal(receipt.amountUnits, 400);
  assert.ok(receipt.signature);
  process.stdout.write(
    'Competition smoke passed: signup without email, real wallet, vendor policy, and signed sandbox CLI settlement.\n',
  );
}

async function main() {
  docker(['version', '--format', '{{.Server.Version}}']);
  docker([
    'run',
    '--rm',
    '-d',
    '--name',
    name,
    '-e',
    `POSTGRES_PASSWORD=${scratchPassword}`,
    '-e',
    `POSTGRES_DB=${dbName}`,
    '-p',
    `${host}::5432`,
    'postgres:16',
  ]);
  started = true;
  let ready = false;
  for (let attempt = 0; attempt < 30 && !stopping; attempt++) {
    try {
      docker(['exec', name, 'pg_isready', '-h', host, '-U', 'postgres', '-d', dbName]);
      ready = true;
      break;
    } catch {
      await setTimeout(500);
    }
  }
  if (!ready) throw new Error('The disposable database did not become ready.');
  const binding = docker(['port', name, '5432/tcp']);
  const match = /^127\.0\.0\.1:(\d+)$/.exec(binding);
  if (!match?.[1]) throw new Error('Expected a loopback-only PostgreSQL port.');
  const port = await freePort();
  const origin = `http://${host}:${port}`;
  const sandboxEnv = {
    ...process.env,
    NODE_ENV: 'development',
    NEXT_TELEMETRY_DISABLED: '1',
    ALMONER_COMPETITION_MODE: '1',
    ALMONER_MAIL_URL: '',
    ALMONER_MAIL_TOKEN: '',
    ALMONER_OWNER_EMAIL: '',
    BETTER_AUTH_TRUSTED_ORIGINS: '',
    NEXT_PUBLIC_API_URL: '',
    BETTER_AUTH_URL: origin,
    NEXT_PUBLIC_APP_URL: origin,
    BETTER_AUTH_SECRET: randomBytes(40).toString('hex'),
    DATABASE_URL: `postgresql://postgres:${scratchPassword}@${binding}/${dbName}`,
    ALMONER_LEDGER_PRIVATE_KEY: generateKeyPairSync('ed25519')
      .privateKey.export({ format: 'der', type: 'pkcs8' })
      .toString('base64'),
  };
  for (const args of [
    ['generate'],
    ['migrate', 'deploy', '--config', 'prisma.release.config.ts'],
  ]) {
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', ...args], {
      env: sandboxEnv,
      stdio: 'inherit',
    });
  }
  if (stopping) return;
  process.stdout.write(`Open the full Almoner competition app: ${origin}\n`);
  process.stdout.write(
    'Use a made-up email. No verification email or real payment is sent. Ctrl+C stops the sandbox.\n',
  );
  app = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'dev', '--hostname', host, '--port', String(port)],
    {
      env: sandboxEnv,
      stdio: 'inherit',
      windowsHide: true,
    },
  );
  if (process.argv.includes('--check')) {
    await verifyCompetition(origin);
    return;
  }
  await new Promise((resolve, reject) => {
    app.once('error', reject);
    app.once('exit', (code) => {
      if (!stopping && code) process.exitCode = code;
      resolve();
    });
  });
}

main()
  .catch(() => {
    process.stderr.write(
      'Could not start the competition sandbox. Start Docker and run npm ci --ignore-scripts first.\n',
    );
    process.exitCode = 1;
  })
  .finally(stop);
