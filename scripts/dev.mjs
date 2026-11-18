import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Both services inherit the terminal so setup errors are visible where developers start the app.
const root = fileURLToPath(new URL('../', import.meta.url));
const children = new Set();
let stopping = false;

function start(script, args = []) {
  const child = spawn(process.execPath, [script, ...args], { cwd: root, stdio: 'inherit' });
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
start('node_modules/@angular/cli/bin/ng.js', ['serve', '--port', '4304', ...process.argv.slice(2)]);
