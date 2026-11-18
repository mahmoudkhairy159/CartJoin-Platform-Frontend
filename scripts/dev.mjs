import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

// Both services inherit the terminal so setup errors are visible where developers start the app.
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const { values } = parseArgs({
  args: args.map((arg, index) =>
    arg === '--ssl' && ['true', 'false'].includes(args[index + 1]) ? '--ssl=' + args[index + 1] : arg
  ),
  allowNegative: true,
  options: { port: { type: 'string' }, ssl: { type: 'boolean' } },
  strict: false,
  allowPositionals: true
});
// Angular honors PORT before its CLI option.
const envPort = process.env.PORT ? Number(process.env.PORT) : NaN;
const port = Number.isNaN(envPort) ? Number(values.port ?? 4304) : envPort;
const demoPort = Number(process.env.PRODUCT_DEMO_PORT || (port === 4304 ? 4315 : port + 1));
if (![port, demoPort].every(value => Number.isInteger(value) && value >= 1 && value <= 65535) || port === demoPort) {
  throw new Error('Choose two distinct ports from 1 to 65535 for --port and PRODUCT_DEMO_PORT.');
}
const protocol = values.ssl === true || values.ssl === 'true' ? 'https' : 'http';
const childEnv = {
  ...process.env,
  PRODUCT_DEMO_PORT: String(demoPort),
  PRODUCT_DEMO_PUBLIC_ORIGINS: process.env.PRODUCT_DEMO_PUBLIC_ORIGINS ||
    ['localhost', '127.0.0.1', '[::1]'].map(host => `${protocol}://${host}:${port}`).join(',')
};
const children = new Set();
let stopping = false;

function start(script, args = []) {
  const child = spawn(process.execPath, [script, ...args], { cwd: root, env: childEnv, stdio: 'inherit' });
  children.add(child);
  child.once('exit', (code) => {
    children.delete(child);
    if (!stopping) stop(code ?? 1);
  });
  child.once('error', (error) => {
    console.error(error.message);
    stop(1);
  });
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
}
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
start('scripts/product-demo/server.cjs');
start('node_modules/@angular/cli/bin/ng.js', ['serve', ...args]);
