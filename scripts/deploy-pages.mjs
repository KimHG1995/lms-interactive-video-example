// dist/site 를 gh-pages 브랜치로 올린다 (GitHub Pages 배포).
// 빌드 결과만 담은 커밋 하나로 gh-pages 를 매번 덮어쓴다. 소스 브랜치 이력은 건드리지 않는다.
// 평소에는 GitHub Actions 가 돌린다 (.github/workflows/pages.yml). 실제 Turnstile 키는 거기서만 빌드에 들어간다.
import { execFile } from 'node:child_process';
import { cp, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(root, 'dist/site');

// 손으로 올리면 실제 Turnstile 키 없이 빌드한 화면이 배포본을 덮어쓴다. 알고 하는 때만 --local 을 붙인다.
if (process.env.GITHUB_ACTIONS !== 'true' && !process.argv.includes('--local')) {
  console.error(
    '배포는 main 에 올리면 GitHub Actions 가 합니다 (.github/workflows/pages.yml).\n' +
      '지금 만든 dist/site 를 그대로 올리려면 --local 을 붙이세요. 그 화면에는 실제 Turnstile 키가 들어 있지 않습니다.',
  );
  process.exit(1);
}

// GitHub Actions 에서는 작업용 토큰으로 올린다. 토큰은 명령줄이 아니라 환경 변수로 git 에 넘겨서 오류 기록에 남지 않게 한다.
const ci = process.env.GITHUB_ACTIONS === 'true';
const token = ci ? process.env.GITHUB_TOKEN : undefined;
const env = token
  ? {
      ...process.env,
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
      GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`,
    }
  : process.env;

const git = async (cwd, ...args) =>
  (await run('git', args, { cwd, env, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();

if (!(await stat(path.join(SITE, 'index.html')).then(() => true, () => false))) {
  console.error('dist/site 가 없습니다. 먼저 pnpm build 를 실행하세요.');
  process.exit(1);
}

const remote = await git(root, 'remote', 'get-url', 'origin');
// Actions 에는 git 사용자가 없으므로 Actions 봇의 이름으로 커밋한다.
const name = ci ? 'github-actions[bot]' : await git(root, 'config', 'user.name');
const email = ci
  ? '41898282+github-actions[bot]@users.noreply.github.com'
  : await git(root, 'config', 'user.email');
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
