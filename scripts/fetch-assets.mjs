// 외부 자산 내려받기: H5P 공식 허브의 라이브러리 묶음, CC BY 영상, 화면 글꼴.
// 이미 받은 파일은 건너뛴다. 다시 받으려면 `pnpm assets --force`.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');

// 내려받은 파일은 종류별로 전용 폴더에 둔다 (스크립트와 섞지 않는다).
const HUB_ZIP = path.join(root, 'vendor/hub-bundle/interactive-video.h5p');
const HUB_DIR = path.join(root, 'vendor/hub-extracted');
const VIDEO = path.join(root, 'vendor/video/berry-smoothie.mp4');
// 글꼴은 빌드가 public/ 에서 그대로 집어 간다. 저장소에는 넣지 않는다 (.gitignore).
const FONT = path.join(root, 'public/fonts/pretendard/PretendardVariable.woff2');
const FONT_SHA256 = '9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4';

const exists = (p) => stat(p).then(() => true, () => false);

async function download(url, file) {
  if (!force && (await exists(file))) {
    console.log(`건너뜀 (이미 있음): ${path.relative(root, file)}`);
    return false;
  }
  await mkdir(path.dirname(file), { recursive: true });
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url} -> HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
  const { size } = await stat(file);
  console.log(`받음: ${path.relative(root, file)} (${(size / 1e6).toFixed(1)} MB)`);
  return true;
}

// 1) Interactive Video와 그 의존 라이브러리 전체 (H5P Hub 공식 배포본)
const hubChanged = await download('https://api.h5p.org/v1/content-types/H5P.InteractiveVideo', HUB_ZIP);
if (hubChanged || !(await exists(HUB_DIR))) {
  await rm(HUB_DIR, { recursive: true, force: true });
  await mkdir(HUB_DIR, { recursive: true });
  await run('unzip', ['-q', '-o', HUB_ZIP, '-d', HUB_DIR]);
  console.log(`압축 해제: ${path.relative(root, HUB_DIR)}`);
}

// 2) "Berry Smoothie" by Joanna Siemek, CC BY 3.0, https://vimeo.com/68264542
//    (h5p.org 공식 Interactive Video 예제가 쓰는 영상)
await download('https://h5p.org/sites/default/files/h5p/iv.mp4', VIDEO);

// 3) Pretendard 1.3.9, SIL Open Font License 1.1, https://github.com/orioncactus/pretendard
//    있는 파일이 그 판의 것인지 해시로 확인한다. 다르면 멈춘다 (파일은 그대로 둔다).
await download(
  'https://raw.githubusercontent.com/orioncactus/pretendard/v1.3.9/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2',
  FONT,
);
const fontHash = createHash('sha256').update(await readFile(FONT)).digest('hex');
if (fontHash !== FONT_SHA256) {
  throw new Error(`${path.relative(root, FONT)} 이 Pretendard 1.3.9 의 파일과 다릅니다. 지우고 pnpm assets 로 다시 받으세요.`);
}
