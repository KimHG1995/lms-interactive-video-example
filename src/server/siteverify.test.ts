import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  SITEVERIFY_URL,
  TEST_SECRETS,
  clientKeys,
  enforceClaims,
  pickSecret,
  resolveKeys,
  verifyTurnstileToken,
} from './siteverify.ts';

// 모양만 실제 키와 같은 가짜 값 (실제 키는 0x 로, 시험용 키는 1x, 2x, 3x 로 시작한다)
const LIVE_SITEKEY = '0x4AAAAAAAfakeSitekey0000';
const LIVE_SECRET = '0x4AAAAAAAfakeSecret0000000000000000';
const TEST_SITEKEY = '1x00000000000000000000AA';

/** 정해 둔 답을 돌려주고, 받은 요청을 적어 두는 가짜 fetch */
function fakeFetch(answer: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    if (answer instanceof Error) throw answer;
    return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), {
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { fetcher, calls };
}

test('토큰과 비밀 키를 siteverify 에 JSON 으로 보낸다', async () => {
  const { fetcher, calls } = fakeFetch({ success: true });

  await verifyTurnstileToken('XXXX.DUMMY.TOKEN.XXXX', 'secret-key', fetcher);

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, SITEVERIFY_URL);
  assert.equal(calls[0]?.init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), {
    secret: 'secret-key',
    response: 'XXXX.DUMMY.TOKEN.XXXX',
  });
});

test('Cloudflare 가 받아들이면 통과이고, 함께 온 action 과 cdata 를 전한다', async () => {
  const { fetcher } = fakeFetch({
    success: true,
    'error-codes': [],
    action: 'suspicious-click',
    cdata: 'scripted',
    hostname: 'localhost',
  });

  assert.deepEqual(await verifyTurnstileToken('token', 'secret', fetcher), {
    success: true,
    errorCodes: [],
    action: 'suspicious-click',
    cdata: 'scripted',
    hostname: 'localhost',
  });
});

test('Cloudflare 가 거절하면 실패이고 오류 코드를 전한다', async () => {
  const { fetcher } = fakeFetch({ success: false, 'error-codes': ['timeout-or-duplicate'] });

  assert.deepEqual(await verifyTurnstileToken('token', 'secret', fetcher), {
    success: false,
    errorCodes: ['timeout-or-duplicate'],
  });
});

test('토큰이 없거나 너무 길면 Cloudflare 에 묻지 않고 실패로 본다', async () => {
  const { fetcher, calls } = fakeFetch({ success: true });

  assert.deepEqual(await verifyTurnstileToken('', 'secret', fetcher), {
    success: false,
    errorCodes: ['missing-input-response'],
  });
  assert.deepEqual(await verifyTurnstileToken(undefined, 'secret', fetcher), {
    success: false,
    errorCodes: ['missing-input-response'],
  });
  assert.deepEqual(await verifyTurnstileToken('x'.repeat(2049), 'secret', fetcher), {
    success: false,
    errorCodes: ['invalid-input-response'],
  });
  assert.equal(calls.length, 0);
});

test('Cloudflare 에 닿지 못하거나 답을 읽을 수 없으면 실패로 본다', async () => {
  const down = fakeFetch(new Error('network down'));
  const garbled = fakeFetch('<html>502</html>');

  assert.deepEqual(await verifyTurnstileToken('token', 'secret', down.fetcher), {
    success: false,
    errorCodes: ['siteverify-unreachable'],
  });
  assert.deepEqual(await verifyTurnstileToken('token', 'secret', garbled.fetcher), {
    success: false,
    errorCodes: ['siteverify-unreachable'],
  });
});

test('success 가 true 가 아니면 통과로 보지 않는다', async () => {
  const { fetcher } = fakeFetch({ success: 'true' });

  assert.equal((await verifyTurnstileToken('token', 'secret', fetcher)).success, false);
});

test('비밀 키를 정해 두었으면 늘 그 키를 쓴다', () => {
  assert.equal(pickSecret('real-secret', 'reject'), 'real-secret');
  assert.equal(pickSecret('real-secret', undefined), 'real-secret');
});

test('비밀 키가 없으면 시험용 키를 쓰고, 거절을 시험할 때만 늘 실패하는 키를 쓴다', () => {
  assert.equal(pickSecret(undefined, undefined), TEST_SECRETS.pass);
  assert.equal(pickSecret('', 'pass'), TEST_SECRETS.pass);
  assert.equal(pickSecret(undefined, 'reject'), TEST_SECRETS.reject);
  assert.equal(pickSecret(undefined, { mode: 'reject' }), TEST_SECRETS.pass);
});

test('사이트 키와 비밀 키가 둘 다 없으면 시험용 키로 돈다', () => {
  assert.deepEqual(resolveKeys(undefined, undefined), { kind: 'test' });
  assert.deepEqual(resolveKeys('', '  '), { kind: 'test' });
  assert.deepEqual(resolveKeys(TEST_SITEKEY, TEST_SECRETS.pass), { kind: 'test' });
});

test('실제 사이트 키와 비밀 키가 둘 다 있으면 실제 키로 돈다', () => {
  // 파일에서 읽은 값에 붙은 공백과 줄바꿈은 떼어 낸다.
  assert.deepEqual(resolveKeys(` ${LIVE_SITEKEY}`, `${LIVE_SECRET}\n`), {
    kind: 'live',
    sitekey: LIVE_SITEKEY,
    secret: LIVE_SECRET,
  });
});

test('키가 한쪽만 있으면 빠진 쪽을 알려 준다', () => {
  assert.deepEqual(resolveKeys(LIVE_SITEKEY, undefined), { kind: 'incomplete', missing: 'secret' });
  assert.deepEqual(resolveKeys(undefined, LIVE_SECRET), { kind: 'incomplete', missing: 'sitekey' });
});

test('시험용 키는 실제 키와 짝이 되지 못한다', () => {
  // 시험용 비밀 키는 실제 토큰을 거절하고, 실제 비밀 키는 시험용 토큰을 거절한다.
  assert.deepEqual(resolveKeys(LIVE_SITEKEY, TEST_SECRETS.pass), { kind: 'incomplete', missing: 'secret' });
  assert.deepEqual(resolveKeys(TEST_SITEKEY, LIVE_SECRET), { kind: 'incomplete', missing: 'sitekey' });
});

test('화면에는 어떤 키로 도는지와 사이트 키만 넘긴다', () => {
  assert.deepEqual(clientKeys(LIVE_SITEKEY, LIVE_SECRET, true), { state: 'live', sitekey: LIVE_SITEKEY });
  assert.deepEqual(clientKeys(undefined, undefined, true), { state: 'test', sitekey: '' });
  assert.deepEqual(clientKeys(LIVE_SITEKEY, undefined, true), { state: 'no-secret', sitekey: '' });
  assert.deepEqual(clientKeys(undefined, LIVE_SECRET, true), { state: 'no-sitekey', sitekey: '' });
});

test('검증을 다른 서버가 맡으면 사이트 키만 보고 정한다', () => {
  // 정적 배포나 LMS 백엔드를 쓰는 경우. 비밀 키는 그 서버에 있다.
  assert.deepEqual(clientKeys(LIVE_SITEKEY, undefined, false), { state: 'live', sitekey: LIVE_SITEKEY });
  assert.deepEqual(clientKeys(undefined, LIVE_SECRET, false), { state: 'test', sitekey: '' });
});

const EXPECTED = { action: 'suspicious-click', hostnames: ['localhost', '127.0.0.1'] };
const PASSED = { success: true, errorCodes: [], action: 'suspicious-click', hostname: 'localhost' };

test('통과한 토큰도 용도와 발급 주소가 기대한 값이어야 받아들인다', () => {
  assert.deepEqual(enforceClaims(PASSED, EXPECTED), PASSED);
  assert.equal(enforceClaims({ ...PASSED, hostname: '127.0.0.1' }, EXPECTED).success, true);
});

test('다른 용도로 받은 토큰은 거절한다', () => {
  assert.deepEqual(enforceClaims({ ...PASSED, action: 'login' }, EXPECTED), {
    ...PASSED,
    action: 'login',
    success: false,
    errorCodes: ['action-mismatch'],
  });
  assert.deepEqual(enforceClaims({ success: true, errorCodes: [], hostname: 'localhost' }, EXPECTED).errorCodes, [
    'action-mismatch',
  ]);
});

test('다른 주소에서 받은 토큰은 거절한다', () => {
  assert.deepEqual(enforceClaims({ ...PASSED, hostname: 'elsewhere.example' }, EXPECTED), {
    ...PASSED,
    hostname: 'elsewhere.example',
    success: false,
    errorCodes: ['hostname-mismatch'],
  });
  assert.deepEqual(
    enforceClaims({ success: true, errorCodes: [], action: 'suspicious-click' }, EXPECTED).errorCodes,
    ['hostname-mismatch'],
  );
});

test('Cloudflare 가 이미 거절한 결과는 그대로 둔다', () => {
  const rejected = { success: false, errorCodes: ['timeout-or-duplicate'] };

  assert.deepEqual(enforceClaims(rejected, EXPECTED), rejected);
});
