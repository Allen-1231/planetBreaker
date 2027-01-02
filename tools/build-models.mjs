/* 用 Blender 重新產生 public/models/ 的船艦模型。
   npm run models            全部重建
   npm run models -- fighter 只重建指定的船
   Blender 不在預設位置時，用環境變數 BLENDER 指定執行檔。 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = join(root, 'public', 'models');
const AT_ONCE = 2; // 同時烘焙的數量，太多會把顯示卡記憶體用完

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const folder = 'C:/Program Files/Blender Foundation';
  if (!existsSync(folder)) return 'blender';
  const newest = readdirSync(folder).sort().at(-1);
  return join(folder, newest, 'blender.exe');
}

function build(name) {
  return new Promise((resolve, reject) => {
    const script = join(root, 'tools', 'blender', 'build.py');
    const args = ['-b', '--factory-startup', '--python-exit-code', '1', '-P', script, '--', name, output];
    const blender = spawn(findBlender(), args, { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
    let log = '';
    blender.stdout.on('data', (text) => (log += text));
    blender.stderr.on('data', (text) => (log += text));
    blender.on('error', reject);
    blender.on('close', (code) => {
      if (code !== 0) return reject(new Error(`${name} 建置失敗\n${log.slice(-3000)}`));
      const size = statSync(join(output, `${name}.glb`)).size / 1024;
      console.log(log.match(/SHIP .*/)[0], `${size.toFixed(0)} KB`);
      resolve();
    });
  });
}

const all = readdirSync(join(root, 'tools', 'blender', 'ships'))
  .filter((file) => file.endsWith('.py'))
  .map((file) => file.slice(0, -3));
const queue = process.argv.length > 2 ? process.argv.slice(2) : all;
mkdirSync(output, { recursive: true });
async function worker() {
  while (queue.length) await build(queue.shift());
}
await Promise.all(Array.from({ length: AT_ONCE }, worker));
