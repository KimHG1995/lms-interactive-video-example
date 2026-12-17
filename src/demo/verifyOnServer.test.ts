import assert from 'node:assert/strict';
import { test } from 'node:test';

import { verifyOnServer } from './verifyOnServer.ts';

function fakeFetch(status: number, answer: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fetcher, calls };
}

test('토큰과 시험 상황을 검증 서버에 보낸다', async () => {
  const { fetcher, calls } = fakeFetch(200, { success: true, errorCodes: [] });

  await verifyOnServer('./api/turnstile/verify', 'XXXX.DUMMY.TOKEN.XXXX', 'reject', fetcher);

  assert.equal(calls[0]?.url, './api/turnstile/verify');
  assert.equal(calls[0]?.init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { token: 'XXXX.DUMMY.TOKEN.XXXX', mode: 'reject' });
});

test('서버가 통과라고 하면 통과다', async () => {
  const { fetcher } = fakeFetch(200, { success: true, errorCodes: [] });

  assert.deepEqual(await verifyOnServer('/verify', 'token', 'pass', fetcher), { success: true });
});

test('서버가 거절하면 첫 오류 코드를 함께 돌려준다', async () => {
  const { fetcher } = fakeFetch(200, { success: false, errorCodes: ['invalid-input-response', 'bad-request'] });

  assert.deepEqual(await verifyOnServer('/verify', 'token', 'pass', fetcher), {
    success: false,
    code: 'invalid-input-response',
  });
});

test('서버가 답하지 못하면 오류를 낸다 (통과로도 거절로도 보지 않는다)', async () => {
  const { fetcher } = fakeFetch(502, { message: 'bad gateway' });

  await assert.rejects(verifyOnServer('/verify', 'token', 'pass', fetcher), /502/);
});
