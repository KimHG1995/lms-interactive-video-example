import assert from 'node:assert/strict';
import { test } from 'node:test';

import { serveContent } from './contentOverride.ts';

const BASE = 'https://lms.example/course/';
const CONTENT_URL = 'https://lms.example/course/h5p/content/content.json';

/** 요청을 기록하고 주소를 본문으로 돌려주는 가짜 fetch 를 가진 창 */
function fakeWindow() {
  const calls: string[] = [];
  const original = async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    return new Response(`original:${url}`);
  };
  return { scope: { fetch: original as typeof fetch }, original, calls };
}

test('정한 주소의 요청에는 넘겨받은 내용을 돌려준다', async () => {
  const { scope, calls } = fakeWindow();
  serveContent(CONTENT_URL, { title: '뽑은 문제' }, { scope, base: BASE });

  const response = await scope.fetch(CONTENT_URL, { credentials: 'include' });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { title: '뽑은 문제' });
  assert.deepEqual(calls, []);
});

test('상대 주소, URL 객체, Request 객체로 요청해도 같은 주소면 돌려준다', async () => {
  const { scope } = fakeWindow();
  serveContent('./h5p/content/content.json', { n: 1 }, { scope, base: BASE });

  assert.deepEqual(await (await scope.fetch('h5p/content/content.json')).json(), { n: 1 });
  assert.deepEqual(await (await scope.fetch(new URL(CONTENT_URL))).json(), { n: 1 });
  assert.deepEqual(await (await scope.fetch(new Request(CONTENT_URL))).json(), { n: 1 });
});

test('다른 주소의 요청은 원래 fetch 로 넘긴다', async () => {
  const { scope, calls } = fakeWindow();
  serveContent(CONTENT_URL, { n: 1 }, { scope, base: BASE });

  const response = await scope.fetch('https://lms.example/course/h5p/h5p.json');

  assert.equal(await response.text(), 'original:https://lms.example/course/h5p/h5p.json');
  assert.deepEqual(calls, ['https://lms.example/course/h5p/h5p.json']);
});

test('그만두면 원래 fetch 로 되돌린다', async () => {
  const { scope, original, calls } = fakeWindow();
  const stop = serveContent(CONTENT_URL, { n: 1 }, { scope, base: BASE });

  stop();

  assert.equal(scope.fetch, original);
  await scope.fetch(CONTENT_URL);
  assert.deepEqual(calls, [CONTENT_URL]);
});

test('둘을 걸었다가 어느 순서로 풀어도 남은 것은 계속 돌려주고, 다 풀면 원래대로 돌아간다', async () => {
  const { scope, original } = fakeWindow();
  const other = 'https://lms.example/course/other/content/content.json';
  const stopFirst = serveContent(CONTENT_URL, { n: 1 }, { scope, base: BASE });
  const stopSecond = serveContent(other, { n: 2 }, { scope, base: BASE });

  stopFirst();
  assert.deepEqual(await (await scope.fetch(other)).json(), { n: 2 });
  assert.equal(await (await scope.fetch(CONTENT_URL)).text(), `original:${CONTENT_URL}`);

  stopSecond();
  stopSecond(); // 두 번 불러도 탈이 없다
  assert.equal(scope.fetch, original);
});

test('그 사이 다른 코드가 fetch 를 덧씌웠으면 건드리지 않는다', async () => {
  const { scope } = fakeWindow();
  const stop = serveContent(CONTENT_URL, { n: 1 }, { scope, base: BASE });
  const ours = scope.fetch;
  const theirs = ((input: RequestInfo | URL, init?: RequestInit) => ours(input, init)) as typeof fetch;
  scope.fetch = theirs;

  stop();

  assert.equal(scope.fetch, theirs);
  // 덧씌운 것이 우리 것을 부르더라도, 풀린 뒤에는 원래 응답이 나온다
  assert.equal(await (await scope.fetch(CONTENT_URL)).text(), `original:${CONTENT_URL}`);
});
