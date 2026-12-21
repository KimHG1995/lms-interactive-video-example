import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type AuditRecord, handleAuditRequest } from './auditEndpoint.ts';

const PAGE = 'https://kimhg1995.github.io';
const ENDPOINT = 'https://verify.example.workers.dev/audit';

function setup() {
  const records: AuditRecord[] = [];
  return { records, config: { origins: [PAGE], sink: (record: AuditRecord) => records.push(record) } };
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

const SESSION = '3f0c5a1e-8a52-4d0b-9a6e-0c1d2e3f4a5b';

test('허용한 화면이 보낸 의심 기록을 남기고 내용 없이 답한다', async () => {
  const { config, records } = setup();

  const response = await handleAuditRequest(
    post({ session: SESSION, type: 'suspicion', event: { kind: 'pathless', at: 12.4, target: '재생 (k)' } }),
    config,
  );

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), PAGE);
  assert.deepEqual(records, [
    { log: 'lms-audit', type: 'suspicion', session: SESSION, origin: PAGE, kind: 'pathless', at: 12.4, target: '재생 (k)' },
  ]);
});

test('사람 확인, 잠금, 환경 기록도 받는다', async () => {
  const { config, records } = setup();

  await handleAuditRequest(post({ session: SESSION, type: 'challenge', event: { kind: 'passed', took: 1700, verified: true } }), config);
  await handleAuditRequest(post({ session: SESSION, type: 'lock', event: { kind: 'locked', strikes: 3 } }), config);
  await handleAuditRequest(post({ session: SESSION, type: 'environment', event: { kind: 'opened', renderer: 'SwiftShader' } }), config);

  assert.deepEqual(
    records.map((record) => [record.type, record.kind]),
    [
      ['challenge', 'passed'],
      ['lock', 'locked'],
      ['environment', 'opened'],
    ],
  );
  assert.equal(records[0]?.verified, true);
});

test('다른 출처에서 온 요청은 받지 않고 남기지도 않는다', async () => {
  const { config, records } = setup();

  const response = await handleAuditRequest(
    post({ session: SESSION, type: 'suspicion', event: { kind: 'scripted' } }, 'https://evil.example'),
    config,
  );

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal(records.length, 0);
});

test('모르는 종류나 모양이 맞지 않는 기록은 거절한다', async () => {
  const { config, records } = setup();
  const bad = [
    { session: SESSION, type: 'whatever', event: { kind: 'x' } },
    { session: SESSION, type: 'suspicion' },
    { session: SESSION, type: 'suspicion', event: 'pathless' },
    { session: SESSION, type: 'suspicion', event: { at: 3 } }, // kind 가 없다
    { session: 'has spaces and <tags>', type: 'suspicion', event: { kind: 'scripted' } },
    { type: 'suspicion', event: { kind: 'scripted' } },
    'not json',
  ];

  for (const body of bad) {
    const response = await handleAuditRequest(post(body), config);
    assert.equal(response.status, 400, JSON.stringify(body));
  }
  assert.equal(records.length, 0);
});

test('정해 둔 모양의 값만 남긴다: 긴 글은 자르고, 겹친 값과 이상한 이름은 버린다', async () => {
  const { config, records } = setup();

  await handleAuditRequest(
    post({
      session: SESSION,
      type: 'suspicion',
      event: {
        kind: 'software-gpu',
        note: 'x'.repeat(500),
        at: Number.NaN,
        nested: { secret: 1 },
        list: [1, 2],
        'bad key!': 'x',
        log: 'spoofed',
        origin: 'https://spoofed.example',
        session: 'spoofed',
        type: 'spoofed',
        value: 640,
      },
    }),
    config,
  );

  assert.deepEqual(Object.keys(records[0] ?? {}).sort(), ['kind', 'log', 'note', 'origin', 'session', 'type', 'value']);
  assert.equal(records[0]?.note, 'x'.repeat(200));
  // 서버가 채우는 값은 본문으로 덮어쓸 수 없다.
  assert.equal(records[0]?.log, 'lms-audit');
  assert.equal(records[0]?.origin, PAGE);
  assert.equal(records[0]?.session, SESSION);
  assert.equal(records[0]?.type, 'suspicion');
});

test('값이 너무 많은 기록은 앞의 것만 남긴다', async () => {
  const { config, records } = setup();
  const event: Record<string, unknown> = { kind: 'scripted' };
  for (let index = 0; index < 40; index += 1) event[`field${String.fromCharCode(97 + (index % 26))}${index > 25 ? 'x' : ''}`] = index;

  await handleAuditRequest(post({ session: SESSION, type: 'suspicion', event }), config);

  assert.ok(Object.keys(records[0] ?? {}).length <= 4 + 16);
});

test('큰 본문은 읽지 않는다', async () => {
  const { config, records } = setup();

  const response = await handleAuditRequest(
    post({ session: SESSION, type: 'suspicion', event: { kind: 'scripted', note: 'x'.repeat(9000) } }),
    config,
  );

  assert.equal(response.status, 413);
  assert.equal(records.length, 0);
});

test('사전 요청(OPTIONS)에는 POST 와 JSON 본문을 허용한다고 답한다', async () => {
  const { config } = setup();

  const response = await handleAuditRequest(new Request(ENDPOINT, { method: 'OPTIONS', headers: { origin: PAGE } }), config);

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-methods'), 'POST');
  assert.equal(response.headers.get('access-control-allow-headers'), 'content-type');
});
