import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type ServerConfig, handleRequest } from './routes.ts';

const PAGE = 'https://kimhg1995.github.io';
const HOST = 'https://verify.example.workers.dev';

function setup() {
  const audited: unknown[] = [];
  const siteverify: string[] = [];
  const config: ServerConfig = {
    origins: [PAGE],
    verify: {
      secret: '0x4AAAAAAAfakeSecret0000000000000000',
      claims: { action: 'suspicious-click', hostnames: ['kimhg1995.github.io'] },
      fetcher: (async (url: string | URL | Request) => {
        siteverify.push(String(url));
        return new Response(JSON.stringify({ success: true, action: 'suspicious-click', hostname: 'kimhg1995.github.io' }));
      }) as typeof fetch,
    },
    presence: { secret: 'test-only-secret-value', rpIds: ['kimhg1995.github.io'] },
    sink: (record) => audited.push(record),
  };
  return { config, audited, siteverify };
}

function post(path: string, body: unknown): Request {
  return new Request(`${HOST}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: PAGE },
    body: JSON.stringify(body),
  });
}

test('뿌리 주소는 전과 같이 Turnstile 토큰을 검증한다', async () => {
  const { config, siteverify } = setup();

  const response = await handleRequest(post('/', { token: 'real-token' }), config);

  assert.equal(((await response.json()) as { success: boolean }).success, true);
  assert.equal(siteverify.length, 1);
});

test('/audit 는 감사 기록을 받는다', async () => {
  const { config, audited, siteverify } = setup();

  const response = await handleRequest(
    post('/audit', { session: 'session-0001', type: 'suspicion', event: { kind: 'pathless' } }),
    config,
  );

  assert.equal(response.status, 204);
  assert.equal(audited.length, 1);
  assert.equal(siteverify.length, 0);
});

test('/presence/ 아래는 패스키 본인 확인을 맡는다', async () => {
  const { config, siteverify } = setup();

  const response = await handleRequest(post('/presence/challenge', {}), config);

  const answer = (await response.json()) as { success: boolean; challenge: string };
  assert.equal(answer.success, true);
  assert.equal(answer.challenge.split('.').length, 3);
  assert.equal(siteverify.length, 0);
});

test('본인 확인의 결과도 같은 곳에 기록한다', async () => {
  const { config, audited } = setup();

  await handleRequest(post('/presence/verify', {}), config);

  assert.deepEqual(audited, [{ log: 'lms-audit', type: 'presence', kind: 'rejected', origin: PAGE, code: 'bad-request' }]);
});
