// h5p-content/content.mjs + vendor 의 라이브러리, 영상을 묶어 public/ 아래에 세 가지를 만든다.
//   public/h5p/                     풀어 놓은 H5P 패키지 (h5p-standalone 이 그대로 읽는다)
//   public/berry-smoothie-quiz.h5p  LMS 업로드용 패키지
//   public/player/                  h5p-standalone 이 iframe 안에 싣는 H5P 코어 (frame.bundle.js, 스타일)
// public/ 은 Vite 가 개발 서버에서 그대로 내주고, 빌드할 때 dist/site 로 복사한다.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { createContent, meta } from '../h5p-content/content.mjs';
import { l10nOverrides } from '../h5p-content/l10n-ko.mjs';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = path.join(root, 'vendor/hub-extracted');
const VIDEO = path.join(root, 'vendor/video/berry-smoothie.mp4');
const PLAYER = path.join(root, 'node_modules/h5p-standalone/dist');
const SOURCE = path.join(root, 'h5p-content');
const PUBLIC = path.join(root, 'public');
const PKG = path.join(PUBLIC, 'h5p');
const PLAYER_OUT = path.join(PUBLIC, 'player');
const H5P_FILE = path.join(PUBLIC, 'berry-smoothie-quiz.h5p');

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const exists = (p) => stat(p).then(() => true, () => false);
const depKey = (d) => `${d.machineName} ${d.majorVersion}.${d.minorVersion}`;

for (const [what, p] of [['라이브러리', VENDOR], ['영상', VIDEO], ['플레이어', PLAYER]]) {
  if (!(await exists(p))) {
    console.error(`${what}가 없습니다: ${path.relative(root, p)}\n먼저 pnpm install 과 pnpm assets 를 실행하세요.`);
    process.exit(1);
  }
}

// ── 1. 내려받은 라이브러리 색인 ("H5P.MultiChoice 1.16" → 폴더, library.json)
const libraries = new Map();
for (const entry of await readdir(VENDOR, { withFileTypes: true })) {
  const file = path.join(VENDOR, entry.name, 'library.json');
  if (!entry.isDirectory() || !(await exists(file))) continue;
  const json = await readJson(file);
  libraries.set(depKey(json), { dir: entry.name, json });
}
function findLibrary(machineName) {
  const found = [...libraries.entries()].filter(([, lib]) => lib.json.machineName === machineName);
  if (found.length !== 1) throw new Error(`${machineName}: 라이브러리 ${found.length}개 발견 (1개여야 함)`);
  return { key: found[0][0], ...found[0][1] };
}

// ── 2. 콘텐츠 작성 도우미
// 버튼 이름, 피드백 문구 같은 화면 문자열은 콘텐츠(params)에 들어 있어야 번역되어 나온다.
// 각 라이브러리의 semantics.json 에서 common 으로 표시된 필드를 찾아
// language/ko.json 의 번역 기본값으로 채운다 (H5P 편집기가 새 콘텐츠를 만들 때 하는 일과 같다).
function defaultsOf(field, translated) {
  if (field.type === 'group') {
    const values = field.fields.map((f, i) => [f.name, defaultsOf(f, translated?.fields?.[i])]);
    // H5P 는 필드가 하나뿐인 그룹을 그 필드의 값으로 바로 저장한다.
    if (values.length === 1) return values[0][1];
    return Object.fromEntries(values.filter(([, v]) => v !== undefined));
  }
  if (field.type === 'list') return undefined;
  return translated?.default ?? field.default;
}
const l10nCache = new Map();
async function koreanUiStrings(machineName) {
  if (!l10nCache.has(machineName)) {
    const { dir } = findLibrary(machineName);
    const semantics = await readJson(path.join(VENDOR, dir, 'semantics.json'));
    const koFile = path.join(VENDOR, dir, 'language/ko.json');
    const ko = (await exists(koFile)) ? (await readJson(koFile)).semantics : [];
    const out = {};
    semantics.forEach((field, i) => {
      if (!field.common) return;
      const value = defaultsOf(field, ko[i]);
      if (value !== undefined) out[field.name] = value;
    });
    const overrides = l10nOverrides[machineName] ?? {};
    assertKnownKeys(overrides, out, machineName);
    l10nCache.set(machineName, merge(out, overrides));
  }
  return structuredClone(l10nCache.get(machineName));
}
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = merge(base[k], v);
  return out;
}
// 라이브러리 버전이 바뀌어 키가 사라졌거나 오타가 났을 때 조용히 넘어가지 않게 한다.
function assertKnownKeys(over, base, where) {
  for (const [k, v] of Object.entries(over)) {
    if (!isObj(base) || !(k in base)) throw new Error(`h5p-content/l10n-ko.mjs: ${where} 에 없는 문자열 키 "${k}"`);
    if (isObj(v)) assertKnownKeys(v, base[k], `${where}.${k}`);
  }
}
// subContentId 는 xAPI 문장에서 문항을 구분하는 키다. 빌드할 때마다 바뀌지 않게 id 에서 유도한다.
function stableUuid(id) {
  const b = createHash('sha1').update(`${meta.slug}:${id}`).digest().subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = b.toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
const helpers = {
  /** 한국어 화면 문자열 (common 필드 기본값) */
  l10n: koreanUiStrings,
  /** 다른 콘텐츠 안에 들어가는 하위 콘텐츠 한 개를 만든다. */
  async sub(machineName, id, title, params) {
    const lib = findLibrary(machineName);
    return {
      library: lib.key,
      params: merge(await koreanUiStrings(machineName), params),
      subContentId: stableUuid(id),
      metadata: { contentType: lib.json.title, license: 'U', title },
    };
  },
};

const content = await createContent(helpers);

// ── 3. 의존성 계산
const mainLib = findLibrary(meta.mainLibrary);
const used = new Set([mainLib.key]);
JSON.stringify(content, (key, value) => {
  if (key === 'library' && typeof value === 'string') used.add(value);
  return value;
});
function closure(start, kinds) {
  const seen = new Set();
  const queue = [...start];
  while (queue.length) {
    const key = queue.shift();
    if (seen.has(key)) continue;
    const lib = libraries.get(key);
    if (!lib) throw new Error(`패키지에 없는 라이브러리: ${key}`);
    seen.add(key);
    for (const kind of kinds) for (const dep of lib.json[kind] ?? []) queue.push(depKey(dep));
  }
  return [...seen].sort();
}
// 재생에 필요한 것: h5p.json 의 preloadedDependencies 로 선언한다.
const runtime = closure(used, ['preloadedDependencies']);
// 패키지에 넣는 것: 편집기 의존성까지. 라이브러리가 없는 LMS 에 올려도
// "필요한 라이브러리 없음" 으로 거절되지 않고, 올린 뒤 편집도 된다.
const packaged = closure(used, ['preloadedDependencies', 'dynamicDependencies', 'editorDependencies']);
const toDep = (key) => {
  const { machineName, majorVersion, minorVersion } = libraries.get(key).json;
  return { machineName, majorVersion, minorVersion };
};
const runtimeSet = new Set(runtime);
const h5pJson = {
  title: meta.title,
  language: meta.language,
  defaultLanguage: meta.language,
  mainLibrary: meta.mainLibrary,
  embedTypes: mainLib.json.embedTypes ?? ['iframe'],
  license: meta.license,
  ...(meta.authors ? { authors: meta.authors } : {}),
  ...(meta.licenseExtras ? { licenseExtras: meta.licenseExtras } : {}),
  preloadedDependencies: runtime.map(toDep),
  editorDependencies: packaged.filter((key) => !runtimeSet.has(key)).map(toDep),
};

// ── 4. 패키지 폴더 조립
for (const out of [PKG, PLAYER_OUT, H5P_FILE]) await rm(out, { recursive: true, force: true });
await mkdir(path.join(PKG, 'content/videos'), { recursive: true });
const noDotfiles = (src) => !path.basename(src).startsWith('.');
for (const key of packaged) {
  const { dir } = libraries.get(key);
  await cp(path.join(VENDOR, dir), path.join(PKG, dir), { recursive: true, filter: noDotfiles });
}
await writeFile(path.join(PKG, 'h5p.json'), `${JSON.stringify(h5pJson, null, 2)}\n`);
await writeFile(path.join(PKG, 'content/content.json'), `${JSON.stringify(content, null, 2)}\n`);
await cp(VIDEO, path.join(PKG, 'content/videos/berry-smoothie.mp4'));
for (const asset of meta.contentAssets ?? []) {
  await cp(path.join(SOURCE, asset.from), path.join(PKG, 'content', asset.to));
}

// ── 5. .h5p 로 압축 (h5p.json 이 zip 최상위에 와야 한다. 폴더 항목과 숨김 파일은 넣지 않는다)
await run('zip', ['-r', '-D', '-X', '-q', H5P_FILE, '.', '-x', '.*', '-x', '*/.*'], { cwd: PKG });

// ── 6. 플레이어 틀 (iframe 안에서 도는 H5P 코어)
await cp(PLAYER, PLAYER_OUT, { recursive: true, filter: noDotfiles });

const { size } = await stat(H5P_FILE);
console.log(`콘텐츠가 쓰는 라이브러리 ${used.size}개, 재생용 ${runtime.length}개, 패키지 포함 ${packaged.length}개`);
console.log(`만듦: ${path.relative(root, H5P_FILE)} (${(size / 1e6).toFixed(1)} MB)`);
console.log(`만듦: ${path.relative(root, PKG)}/, ${path.relative(root, PLAYER_OUT)}/`);
