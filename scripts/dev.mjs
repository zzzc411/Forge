/**
 * 开发启动器：同时拉起后端（4000）与前端（5173）。
 * 用法：npm run dev
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';

const children = [];

function run(name, args, cwd, color) {
  const child = spawn(npm, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: isWin,
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  children.push(child);

  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (chunk) => {
      buf += chunk.toString();
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) out.write(prefix + line + '\n');
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);

  child.on('exit', (code) => {
    out(`\n${prefix}已退出（code=${code}）`);
  });
  return child;
}

function cleanup() {
  for (const c of children) {
    if (!c.killed) {
      try {
        if (isWin) spawn('taskkill', ['/pid', String(c.pid), '/f', '/t'], { stdio: 'ignore' });
        else c.kill('SIGTERM');
      } catch {
        /* ignore */
      }
    }
  }
}

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});
process.on('exit', cleanup);

console.log('\n  🔥 Forge 开发环境\n');
run('server', ['run', 'start'], resolve(ROOT, 'server'), '33');
run('web', ['run', 'dev'], resolve(ROOT, 'web'), '36');

const out = process.stdout;
out.write('\n  后端  http://localhost:4000/api\n');
out.write('  前端  http://localhost:5173\n\n');
