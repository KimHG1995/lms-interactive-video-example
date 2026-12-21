import assert from 'node:assert/strict';
import { test } from 'node:test';

import { encode } from './base64url.ts';
import { AT, UP, UV, authenticatorData, clientData, makeAuthenticator, sign, text } from './fakeAuthenticator.ts';
import type { SealedCredential } from './presence.ts';
import { type PresenceEndpointConfig, type PresenceRecord, handlePresenceRequest } from './presenceEndpoint.ts';

const RP = 'kimhg1995.github.io';
const PAGE = 'https://kimhg1995.github.io';
const BASE = 'https://verify.example.workers.dev/presence';

function setup(overrides: Partial<PresenceEndpointConfig> = {}) {
  const records: PresenceRecord[] = [];
  const config: PresenceEndpointConfig = {
    secret: 'test-only-secret-value',
    origins: [PAGE],
    rpIds: [RP],
    sink: (record) => records.push(record),
    ...overrides,
  };
  return { config, records };
}

function post(step: string, body: unknown, origin: string | null = PAGE): Request {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (origin !== null) headers.set('origin', origin);
  return new Request(`${BASE}/${step}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

async function call<T>(step: string, body: unknown, config: PresenceEndpointConfig): Promise<{ status: number; answer: T }> {
  const response = await handlePresenceRequest(post(step, body), config);
  return { status: response.status, answer: (await response.json()) as T };
}

type Challenge = { success: boolean; challenge: string };
type Registered = { success: boolean; credential: SealedCredential; errorCodes?: string[] };
type Verified = { success: boolean; errorCodes?: string[] };

test('도전값을 받고, 기기를 등록하고, 그 기기로 본인 확인을 통과한다', async () => {
  const { config, records } = setup();
  const device = await makeAuthenticator();

  const first = await call<Challenge>('challenge', {}, config);
  assert.equal(first.answer.success, true);
  const registered = await call<Registered>(
    'register',
    {
      clientDataJSON: encode(clientData('webauthn.create', text(first.answer.challenge), PAGE)),
      authenticatorData: encode(await authenticatorData(RP, UP | UV | AT, device.id)),
      credentialId: encode(device.id),
      publicKey: encode(device.publicKey),
      algorithm: device.algorithm,
    },
    config,
  );
  assert.equal(registered.answer.success, true);

  const second = await call<Challenge>('challenge', {}, config);
  const data = await authenticatorData(RP, UP | UV);
  const json = clientData('webauthn.get', text(second.answer.challenge), PAGE);
  const verified = await call<Verified>(
    'verify',
    {
      credential: registered.answer.credential,
      clientDataJSON: encode(json),
      authenticatorData: encode(data),
      signature: encode(await sign(device, data, json)),
    },
    config,
  );

  assert.deepEqual(verified, { status: 200, answer: { success: true } });
  // 서버가 본 결과를 스스로 남긴다. 화면이 보낸 기록과 달리 꾸며 낼 수 없다.
  assert.deepEqual(records, [
    { log: 'lms-audit', type: 'presence', kind: 'registered', origin: PAGE },
    { log: 'lms-audit', type: 'presence', kind: 'verified', origin: PAGE },
  ]);
});

test('검증에 실패하면 까닭을 오류 코드로 답하고 기록한다', async () => {
  const { config, records } = setup();

  const { status, answer } = await call<Verified>('verify', { credential: null }, config);

  assert.equal(status, 200);
  assert.deepEqual(answer, { success: false, errorCodes: ['bad-request'] });
  assert.deepEqual(records, [{ log: 'lms-audit', type: 'presence', kind: 'rejected', origin: PAGE, code: 'bad-request' }]);
});

test('비밀 값이 없으면 도전값을 내지 않는다', async () => {
  for (const secret of [undefined, '', '   ']) {
    const { config } = setup({ secret });

    const { answer } = await call<Verified>('challenge', {}, config);

    assert.deepEqual(answer, { success: false, errorCodes: ['presence-unavailable'] });
  }
});

test('다른 출처에서 온 요청은 받지 않는다', async () => {
  const { config } = setup();

  const response = await handlePresenceRequest(post('challenge', {}, 'https://evil.example'), config);

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('모르는 단계는 없다고 답한다', async () => {
  const { config } = setup();

  const { status, answer } = await call<Verified>('reset', {}, config);

  assert.equal(status, 404);
  assert.deepEqual(answer, { success: false, errorCodes: ['not-found'] });
});

test('답은 저장하지 못하게 하고, 허용한 화면만 읽게 한다', async () => {
  const { config } = setup();

  const response = await handlePresenceRequest(post('challenge', {}), config);

  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('access-control-allow-origin'), PAGE);
});
