// 파일 수와 형식에 제한이 있는 곳(Claude 아티팩트 등)에 올릴 묶음을 dist/artifact/ 에 만든다.
// LMS_PACK=폴더 를 주면 그 묶음으로 그 폴더의 .build/artifact/ 에 만든다 (scripts/pack.mjs).
//   - 앱은 소스 저장소 링크와 .h5p 내려받기 버튼을 뺀 채로 빌드한다.
//   - public/ 에서는 재생에 실제로 쓰이는 파일만 고른다. 편집기용 라이브러리, 번역 파일, .h5p 압축본은 뺀다.
// 먼저 `pnpm h5p` 로 public/ 을 만들어 두어야 한다.
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'vite';

import { resolvePack } from './pack.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = resolvePack(root);
const pub = pack.publicDir;
const out = pack.artifactDir;

const MAX_FILES = 256;
const MAX_FILE_BYTES = 32 * 1024 * 1024;
const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
// 아티팩트 검색과 미리보기에 쓰이는 소개 글. 화면에 보이는 것만 적는다. 묶음의 lesson.json 에 blurb 가 있으면 그것을 쓴다.
const DEFAULT_BLURB =
  '과일 스무디 영상 위에 한국어 퀴즈가 뜨는 인터랙티브 비디오 예제입니다. ' +
  '영상을 재생하면 정해진 시점에 객관식, 참/거짓, 빈칸 채우기, 끌어다 놓기 문제가 나오고 점수와 xAPI 이벤트가 옆에 쌓입니다. ' +
  '오른쪽 패널에서 타임라인 탐색 잠금, 배속 제한, 자막, 전체 화면을 켜고 끌 수 있습니다. H5P Interactive Video 플레이어 데모.';
// JS 가 이름을 조립해서 부르는 자산(효과음 등)을 찾을 때 보는 확장자
const ASSET_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.mp3', '.wav', '.woff', '.woff2', '.ttf', '.otf']);

if (!existsSync(path.join(pub, 'h5p', 'h5p.json'))) {
  console.error(`${path.relative(root, pub)}/h5p/ 가 없습니다. 먼저 \`pnpm h5p\` 를 실행하세요.`);
  process.exit(1);
}

// 1. 앱 빌드. public/ 은 통째로 복사하지 않고 아래에서 골라 담는다.
process.env.VITE_SOURCE_URL = '';
process.env.VITE_H5P_DOWNLOAD_URL = '';
await build({
  root,
  logLevel: 'warn',
  build: { outDir: out, emptyOutDir: true, copyPublicDir: false },
});

/** public/ 기준 상대 경로 모음 */
const keep = new Set();
const readJson = async (rel) => JSON.parse(await readFile(path.join(pub, rel), 'utf8'));
const exists = (rel) => existsSync(path.join(pub, rel));

async function walk(rel) {
  const found = [];
  for (const entry of await readdir(path.join(pub, rel), { withFileTypes: true })) {
    const child = path.posix.join(rel, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(child)));
    else found.push(child);
  }
  return found;
}

/** CSS 와 그 CSS 가 url(), @import 로 부르는 파일을 담는다. */
async function keepCss(rel) {
  if (keep.has(rel)) return;
  keep.add(rel);
  const css = await readFile(path.join(pub, rel), 'utf8');
  const refs = [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)|@import\s+['"]([^'"]+)['"]/g)];
  for (const match of refs) {
    const target = (match[1] ?? match[2]).split(/[?#]/)[0];
    if (!target || /^(data:|https?:|\/\/)/.test(target)) continue;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), target));
    if (!exists(resolved) || resolved.endsWith('.eot')) continue; // .eot 는 IE 전용
    if (resolved.endsWith('.css')) await keepCss(resolved);
    else keep.add(resolved);
  }
}

/** JS 안에 이름(확장자 뺀 부분)이 따옴표로 적혀 있는 자산을 담는다. */
async function keepNamedAssets(dir, scripts) {
  const source = (await Promise.all(scripts.map((rel) => readFile(path.join(pub, rel), 'utf8')))).join('\n');
  for (const rel of await walk(dir)) {
    const ext = path.posix.extname(rel);
    if (!ASSET_EXTENSIONS.has(ext)) continue;
    const stem = path.posix.basename(rel, ext);
    if (source.includes(`'${stem}'`) || source.includes(`"${stem}"`) || source.includes(path.posix.basename(rel))) {
      keep.add(rel);
    }
  }
}

// 2. 플레이어 틀 (h5p-standalone 이 iframe 안에 싣는 것)
keep.add('player/frame.bundle.js');
await keepCss('player/styles/h5p.css');

// 3. 콘텐츠와 화면에 적을 글, 문제 은행
keep.add('lesson.json');
keep.add('h5p/h5p.json');
for (const rel of await walk('h5p/content')) keep.add(rel);

// 4. 재생에 쓰이는 라이브러리. h5p.json 에서 시작해 library.json 의 preloadedDependencies 를 따라간다.
const libraries = new Map();
async function visit(dependency) {
  const dir = `h5p/${dependency.machineName}-${dependency.majorVersion}.${dependency.minorVersion}`;
  if (libraries.has(dir)) return;
  const library = await readJson(`${dir}/library.json`);
  libraries.set(dir, library);
  for (const next of library.preloadedDependencies ?? []) await visit(next);
}
for (const dependency of (await readJson('h5p/h5p.json')).preloadedDependencies ?? []) await visit(dependency);

for (const [dir, library] of libraries) {
  keep.add(`${dir}/library.json`);
  const scripts = (library.preloadedJs ?? []).map((file) => `${dir}/${file.path}`);
  for (const rel of scripts) keep.add(rel);
  for (const file of library.preloadedCss ?? []) await keepCss(`${dir}/${file.path}`);
  await keepNamedAssets(dir, scripts);
}

// 5. 복사
for (const rel of keep) {
  const target = path.join(out, rel);
  await mkdir(path.dirname(target), { recursive: true });
  await cp(path.join(pub, rel), target);
}

// 6. 효과음은 MP3 만 싣는다. (OGG 는 올릴 수 있는 형식 목록에 없어 뺐다.)
const soundScript = [...keep].find((rel) => rel.endsWith('H5P.SingleChoiceSet-1.11/scripts/sound-effects.js'));
if (soundScript) {
  const file = path.join(out, soundScript);
  const before = await readFile(file, 'utf8');
  const pick = "player.canPlayType('audio/ogg') ? 'ogg' : 'mp3'";
  if (!before.includes(pick)) throw new Error('sound-effects.js 의 형식 고르는 줄을 찾지 못했습니다.');
  await writeFile(file, before.replace(pick, "'mp3'"));
}

// 7. index.html 의 제목을 묶음의 제목으로 맞추고 소개 글을 넣는다.
const indexFile = path.join(out, 'index.html');
const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const pageTitle = `${(await readJson('h5p/h5p.json')).title}, LMS 인터랙티브 비디오 예제`;
const html = (await readFile(indexFile, 'utf8')).replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(pageTitle)}</title>`);
if (!html.includes('</title>')) throw new Error('index.html 에 <title> 이 없습니다.');
const blurb = escapeHtml(String((await readJson('lesson.json')).blurb ?? DEFAULT_BLURB));
await writeFile(indexFile, html.replace('</title>', `</title>\n    <meta name="claude:search" content="${blurb}" />`));

// 8. 결과 확인
const files = await (async function list(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await list(child)));
    else found.push({ rel: path.relative(out, child).split(path.sep).join('/'), bytes: (await stat(child)).size });
  }
  return found;
})(out);
files.sort((a, b) => a.rel.localeCompare(b.rel));
const total = files.reduce((sum, file) => sum + file.bytes, 0);
await writeFile(pack.artifactList, JSON.stringify(files, null, 2));

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
console.log(`라이브러리 ${libraries.size}개, 파일 ${files.length}개, ${mb(total)}`);
console.log(`만듦: ${path.relative(root, out)}/, 목록: ${path.relative(root, pack.artifactList)}`);
const tooBig = files.filter((file) => file.bytes > MAX_FILE_BYTES);
if (files.length > MAX_FILES || total > MAX_TOTAL_BYTES || tooBig.length) {
  console.error(
    `한도를 넘었습니다 (파일 ${MAX_FILES}개, 파일당 ${mb(MAX_FILE_BYTES)}, 전체 ${mb(MAX_TOTAL_BYTES)}).`,
    tooBig.map((file) => file.rel),
  );
  process.exit(1);
}
