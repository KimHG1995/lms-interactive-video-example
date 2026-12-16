// dist/site 를 gh-pages 브랜치로 올린다 (GitHub Pages 배포).
// 빌드 결과만 담은 커밋 하나로 gh-pages 를 매번 덮어쓴다. 소스 브랜치 이력은 건드리지 않는다.
import { execFile } from 'node:child_process';
import { cp, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(root, 'dist/site');

const git = async (cwd, ...args) => (await run('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();

if (!(await stat(path.join(SITE, 'index.html')).then(() => true, () => false))) {
  console.error('dist/site 가 없습니다. 먼저 pnpm build 를 실행하세요.');
  process.exit(1);
}

const remote = await git(root, 'remote', 'get-url', 'origin');
const name = await git(root, 'config', 'user.name');
const email = await git(root, 'config', 'user.email');
const source = await git(root, 'rev-parse', '--short', 'HEAD');

const tmp = await mkdtemp(path.join(os.tmpdir(), 'pages-'));
try {
  await cp(SITE, tmp, { recursive: true });
  // Jekyll 처리를 끈다. 켜 두면 파일 1800여 개를 다시 훑느라 느리고, 밑줄로 시작하는 파일이 빠진다.
  await writeFile(path.join(tmp, '.nojekyll'), '');
  await git(tmp, 'init', '--quiet', '--initial-branch', 'gh-pages');
  await git(tmp, 'add', '--all');
  await git(tmp, '-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '--quiet', '-m', `deploy: ${source}`);
  await git(tmp, 'push', '--quiet', '--force', remote, 'gh-pages');
} finally {
  await rm(tmp, { recursive: true, force: true });
}
console.log(`gh-pages 로 올렸습니다 (소스 ${source}).`);
