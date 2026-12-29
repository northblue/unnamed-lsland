// One-off, loopback-only lab. No new dependencies in the app or production bundle.
import { build } from 'esbuild';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const app = resolve(here, '../..');
const work = process.argv[2] ? resolve(process.argv[2]) : await mkdtemp(join(tmpdir(), 'island-surf-'));
const site = join(work, 'site');
const files = [
  ['any', 'apekshik/anywater', '071bc0677d5ba1b7ea256d70b07f2433492bf678',
    ['LICENSE', 'NOTICES.md', 'web/vendor/ultra-water.txt', 'web/vendor/sea.js']],
  ['swash', 'Zicore/swash', '339d120f44c268ef43c3d9b30b94b7cc63fcadc8',
    ['LICENSE', 'CREDITS.md', 'src/app/contracts.ts', 'src/gpu/struct.ts', 'src/ocean/longwaves.ts']],
];
const notices = [];
for (const [name, repo, sha, paths] of files) {
  for (const path of paths) {
    const file = join(work, name, path);
    const url = 'https://raw.githubusercontent.com/' + repo + '/' + sha + '/' + path;
    const data = await readFile(file, 'utf8').catch(async error => {
      if (error.code !== 'ENOENT') throw error;
      const response = await fetch(url);
      if (!response.ok) throw Error(url + ' HTTP ' + response.status);
      const data = await response.text();
      await mkdir(resolve(file, '..'), { recursive: true });
      await writeFile(file, data);
      return data;
    });
    if (!/\.(js|ts)$/.test(path)) notices.push(url, data);
  }
}
for (const path of ['src/vendor/wateryjs/LICENSE', 'node_modules/three/LICENSE']) {
  notices.push(path, await readFile(join(app, path), 'utf8'));
}
await mkdir(site, { recursive: true });
await build({
  entryPoints: [join(here, 'trial.js')], bundle: true, outfile: join(site, 'trial.js'),
  nodePaths: [join(app, 'node_modules')], format: 'esm',
  alias: {
    'any-sea': join(work, 'any/web/vendor/sea.js'),
    'swash-swell': join(work, 'swash/src/ocean/longwaves.ts'),
  },
  banner: { js: '/*! See THIRD-PARTY.txt for licenses. */' },
});
await cp(join(app, 'public/models'), join(site, 'models'), { recursive: true });
await cp(join(here, 'index.html'), join(site, 'index.html'));
await writeFile(join(site, 'THIRD-PARTY.txt'), notices.join('\n\n'));
console.log('python3 -m http.server 3108 --bind 127.0.0.1 --directory "' + site + '"');
