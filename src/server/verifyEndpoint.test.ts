import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SITEVERIFY_URL } from './siteverify.ts';
import { type VerifyEndpointConfig, handleVerifyRequest, splitList } from './verifyEndpoint.ts';

// 모양만 실제 키와 같은 가짜 값
const SECRET = '0x4AAAAAAAfakeSecret0000000000000000';
const PAGE = 'https://kimhg1995.github.io';
const ENDPOINT = 'https://verify.example.workers.dev/';

/** 정해 둔 답을 돌려주고, 받은 요청을 적어 두는 가짜 fetch */
function fakeFetch(answer: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fetcher, calls };
}

const PASSED = { success: true, action: 'suspicious-click', hostname: 'kimhg1995.github.io' };

function setup(answer: unknown = PASSED, overrides: Partial<VerifyEndpointConfig> = {}) {
  const { fetcher, calls } = fakeFetch(answer);
  const config: VerifyEndpointConfig = {
    secret: SECRET,
    origins: [PAGE],
    claims: { action: 'suspicious-click', hostnames: ['kimhg1995.github.io'] },
    fetcher,
    ...overrides,
  };
  return { config, calls };
}

function post(body: unknown, origin: string | null = PAGE): Request {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (origin !== null) headers.set('origin', origin);
  return new Request(ENDPOINT, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('허용한 화면에서 온 통과 토큰을 비밀 키로 검증해 성공으로 답한다', async () => {
  const { config, calls } = setup();

  const response = await handleVerifyRequest(post({ token: 'real-token' }), config);

  assert.equal(response.status, 200);
  assert.equal(((await response.json()) as { success: boolean }).success, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, SITEVERIFY_URL);
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { secret: SECRET, response: 'real-token' });
});

test('답에 그 화면만 읽을 수 있다는 머리말을 붙이고, 저장하지 못하게 한다', async () => {
  const { config } = setup();

  const response = await handleVerifyRequest(post({ token: 'real-token' }), config);

  assert.equal(response.headers.get('access-control-allow-origin'), PAGE);
  assert.equal(response.headers.get('vary'), 'Origin');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('브라우저의 사전 요청에는 Cloudflare 를 부르지 않고 허용 범위만 알린다', async () => {
  const { config, calls } = setup();
  const preflight = new Request(ENDPOINT, {
    method: 'OPTIONS',
    headers: { origin: PAGE, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
  });

  const response = await handleVerifyRequest(preflight, config);

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), PAGE);
  assert.equal(response.headers.get('access-control-allow-methods'), 'POST');
  assert.equal(response.headers.get('access-control-allow-headers'), 'content-type');
  assert.equal(calls.length, 0);
});

test('다른 화면에서 온 요청은 받지 않는다', async () => {
  const { config, calls } = setup();

  const response = await handleVerifyRequest(post({ token: 'real-token' }, 'https://evil.example'), config);

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { success: false, errorCodes: ['origin-not-allowed'] });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal(calls.length, 0);
});

test('다른 화면의 사전 요청에도 허용 머리말을 주지 않는다', async () => {
  const { config } = setup();
  const preflight = new Request(ENDPOINT, { method: 'OPTIONS', headers: { origin: 'http://localhost:4580' } });

  const response = await handleVerifyRequest(preflight, config);

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('출처를 밝히지 않은 요청은 받지 않는다', async () => {
  const { config, calls } = setup();

  const response = await handleVerifyRequest(post({ token: 'real-token' }, null), config);

  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test('POST 가 아니면 받지 않는다', async () => {
  const { config, calls } = setup();

  const response = await handleVerifyRequest(new Request(ENDPOINT, { headers: { origin: PAGE } }), config);

  assert.equal(response.status, 405);
  assert.deepEqual(await response.json(), { success: false, errorCodes: ['method-not-allowed'] });
  assert.equal(calls.length, 0);
});

test('본문이 JSON 이 아니면 잘못된 요청으로 답한다', async () => {
  const { config, calls } = setup();

  const response = await handleVerifyRequest(post('token=abc'), config);

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { success: false, errorCodes: ['bad-request'] });
  assert.equal(calls.length, 0);
});

test('토큰이 들어갈 크기를 훨씬 넘는 본문은 읽다가 그만둔다', async () => {
  const { config, calls } = setup();

  const response = await handleVerifyRequest(post({ token: 'x'.repeat(20_000) }), config);

  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { success: false, errorCodes: ['payload-too-large'] });
  assert.equal(calls.length, 0);
});

test('비밀 키가 없으면 Cloudflare 에 묻지 않고 실패로 답한다', async () => {
  for (const secret of [undefined, '', '  ']) {
    const { config, calls } = setup(PASSED, { secret });

    const response = await handleVerifyRequest(post({ token: 'real-token' }), config);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: false, errorCodes: ['keys-missing-secret'] });
    assert.equal(calls.length, 0);
  }
});

test('Cloudflare 가 거절한 토큰은 그 오류 코드와 함께 실패로 답한다', async () => {
  const { config } = setup({ success: false, 'error-codes': ['invalid-input-response'] });

  const response = await handleVerifyRequest(post({ token: 'XXXX.DUMMY.TOKEN.XXXX' }), config);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: false, errorCodes: ['invalid-input-response'] });
});

test('다른 주소에서 받은 토큰은 Cloudflare 가 통과시켰어도 받지 않는다', async () => {
  const { config } = setup({ success: true, action: 'suspicious-click', hostname: 'localhost' });

  const response = await handleVerifyRequest(post({ token: 'real-token' }), config);

  const answer = (await response.json()) as { success: boolean; errorCodes: string[] };
  assert.equal(answer.success, false);
  assert.deepEqual(answer.errorCodes, ['hostname-mismatch']);
});

test('다른 용도로 받은 토큰은 받지 않는다', async () => {
  const { config } = setup({ success: true, action: 'login', hostname: 'kimhg1995.github.io' });

  const response = await handleVerifyRequest(post({ token: 'real-token' }), config);

  assert.deepEqual(((await response.json()) as { errorCodes: string[] }).errorCodes, ['action-mismatch']);
});

test('요청이 시험용 키를 고르려 해도 정해 둔 비밀 키만 쓴다', async () => {
  const { config, calls } = setup();

  await handleVerifyRequest(post({ token: 'real-token', mode: 'reject' }), config);

  assert.equal((JSON.parse(String(calls[0]?.init.body)) as { secret: string }).secret, SECRET);
});

test('어떤 답에도 비밀 키를 싣지 않는다', async () => {
  const requests = [
    post({ token: 'real-token' }),
    post('not json'),
    post({ token: 'real-token' }, 'https://evil.example'),
    new Request(ENDPOINT, { headers: { origin: PAGE } }),
  ];
  for (const request of requests) {
    const { config } = setup();

    const response = await handleVerifyRequest(request, config);

    const headers = [...response.headers].flat().join('\n');
    assert.ok(!`${await response.text()}\n${headers}`.includes(SECRET));
  }
});

test('쉼표로 적은 목록을 나눠 읽고 빈 칸은 버린다', () => {
  assert.deepEqual(splitList(' https://a.example, https://b.example ,,'), ['https://a.example', 'https://b.example']);
  assert.deepEqual(splitList(undefined), []);
  assert.deepEqual(splitList(''), []);
});
