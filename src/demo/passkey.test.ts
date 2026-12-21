import assert from 'node:assert/strict';
import { test } from 'node:test';

import { encode } from '../server/base64url.ts';
import { UP, fakeCredentials, makeAuthenticator } from '../server/fakeAuthenticator.ts';
import { type PresenceEndpointConfig, handlePresenceRequest } from '../server/presenceEndpoint.ts';
import { type PasskeyOptions, createPasskey, describePasskeyState, passkeySupport } from './passkey.ts';

const RP = 'kimhg1995.github.io';
const PAGE = 'https://kimhg1995.github.io';
const URL_BASE = 'https://verify.example.workers.dev/presence';

function memory() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

/** 화면의 요청을 실제 서버 코드에 그대로 넘기는 fetch. 브라우저처럼 출처를 붙인다. */
function server(config: PresenceEndpointConfig) {
  const paths: string[] = [];
  const state = { down: false };
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    paths.push(new URL(String(url)).pathname);
    if (state.down) throw new TypeError('Failed to fetch');
    return handlePresenceRequest(new Request(String(url), { ...init, headers: { ...init?.headers, origin: PAGE } }), config);
  }) as typeof fetch;
  return { fetcher, paths, state };
}

async function setup(credentialOptions: Parameters<typeof fakeCredentials>[2] = {}) {
  const config: PresenceEndpointConfig = { secret: 'test-only-secret-value', origins: [PAGE], rpIds: [RP] };
  const device = await makeAuthenticator();
  const credentials = fakeCredentials(device, PAGE, credentialOptions);
  const storage = memory();
  const backend = server(config);
  const options: PasskeyOptions = { url: URL_BASE, rpId: RP, credentials, storage, fetcher: backend.fetcher };
  return { config, device, credentials, storage, backend, options, passkey: createPasskey(options) };
}

test('패스키를 등록하면 서버가 봉인한 기록을 간직하고, 그 기기로 본인 확인을 통과한다', async () => {
  const { passkey, storage, backend } = await setup();
  assert.equal(passkey.registered, false);

  assert.deepEqual(await passkey.register(), { success: true });
  assert.equal(passkey.registered, true);
  assert.equal(storage.items.size, 1);

  assert.deepEqual(await passkey.confirm(), { success: true });
  assert.deepEqual(backend.paths, ['/presence/challenge', '/presence/register', '/presence/challenge', '/presence/verify']);
});

test('기기에 사람 확인(지문, 얼굴, 기기 암호)을 꼭 하라고 요청하고, 등록해 둔 패스키만 받는다', async () => {
  const { passkey, credentials, device } = await setup();
  await passkey.register();
  await passkey.confirm();

  const [create, get] = credentials.calls;
  assert.equal(create?.kind, 'create');
  assert.deepEqual(create?.publicKey.rp, { id: RP, name: 'LMS 인터랙티브 비디오 예제' });
  assert.deepEqual(create?.publicKey.authenticatorSelection, { userVerification: 'required', residentKey: 'discouraged' });
  assert.deepEqual(create?.publicKey.pubKeyCredParams, [
    { type: 'public-key', alg: -7 },
    { type: 'public-key', alg: -257 },
  ]);
  assert.equal(get?.kind, 'get');
  assert.equal(get?.publicKey.rpId, RP);
  assert.equal(get?.publicKey.userVerification, 'required');
  const allowed = get?.publicKey.allowCredentials as { type: string; id: Uint8Array }[];
  assert.equal(allowed.length, 1);
  assert.equal(encode(allowed[0]!.id), encode(device.id));
});

test('새로 열어도 간직해 둔 등록 기록으로 확인한다', async () => {
  const { passkey, options } = await setup();
  await passkey.register();

  const reopened = createPasskey(options);

  assert.equal(reopened.registered, true);
  assert.deepEqual(await reopened.confirm(), { success: true });
});

test('등록한 패스키가 없으면 기기를 부르지 않고 알려 준다', async () => {
  const { passkey, credentials, backend } = await setup();

  const verdict = await passkey.confirm();

  assert.equal(verdict.success, false);
  assert.equal(verdict.code, 'not-registered');
  assert.match(verdict.message ?? '', /등록한 패스키가 없습니다/);
  assert.equal(credentials.calls.length, 0);
  assert.equal(backend.paths.length, 0);
});

test('사용자가 확인 창을 닫으면 실패로 답하고, 등록 기록은 남긴다', async () => {
  const { passkey, credentials } = await setup();
  await passkey.register();
  credentials.options.deny = true;

  const verdict = await passkey.confirm();

  assert.equal(verdict.success, false);
  assert.equal(verdict.code, 'cancelled');
  assert.equal(passkey.registered, true);
});

test('기기가 사람을 확인하지 않은 응답은 서버가 거절한다', async () => {
  const { passkey, credentials } = await setup();
  await passkey.register();
  credentials.options.flags = UP;

  const verdict = await passkey.confirm();

  assert.equal(verdict.success, false);
  assert.equal(verdict.code, 'user-not-verified');
});

test('서버가 등록 기록을 더는 받지 않으면 기록을 지우고 다시 등록하라고 알린다', async () => {
  const { passkey, config } = await setup();
  await passkey.register();
  config.secret = 'rotated-secret';

  const verdict = await passkey.confirm();

  assert.equal(verdict.code, 'credential-invalid');
  assert.match(verdict.message ?? '', /다시 등록/);
  assert.equal(passkey.registered, false);
});

test('서버에 닿지 못하면 실패로 답한다', async () => {
  const { passkey, backend } = await setup();
  await passkey.register();
  backend.state.down = true;

  const verdict = await passkey.confirm();

  assert.equal(verdict.success, false);
  assert.equal(verdict.code, 'unreachable');
  assert.equal(passkey.registered, true);
});

test('등록을 취소하면 아무것도 간직하지 않는다', async () => {
  const { passkey, storage } = await setup({ deny: true });

  const verdict = await passkey.register();

  assert.equal(verdict.code, 'cancelled');
  assert.equal(passkey.registered, false);
  assert.equal(storage.items.size, 0);
});

test('등록을 지우면 다시 등록해야 한다', async () => {
  const { passkey, storage } = await setup();
  await passkey.register();

  passkey.forget();

  assert.equal(passkey.registered, false);
  assert.equal(storage.items.size, 0);
  assert.equal((await passkey.confirm()).code, 'not-registered');
});

test('간직한 기록이 깨져 있으면 등록하지 않은 것으로 본다', async () => {
  const { options, storage } = await setup();
  storage.setItem('lms-passkey', '{"id": 7');

  assert.equal(createPasskey(options).registered, false);
});

test('간직한 기록의 자격 증명 번호를 읽을 수 없으면 기록을 지우고 다시 등록하라고 알린다', async () => {
  const { options, storage, credentials } = await setup();
  storage.setItem('lms-passkey', JSON.stringify({ id: '!!!', publicKey: 'AA', algorithm: -7, rpId: RP, seal: 'AA' }));
  const passkey = createPasskey(options);
  assert.equal(passkey.registered, true);

  const verdict = await passkey.confirm();

  assert.equal(verdict.code, 'credential-invalid');
  assert.equal(passkey.registered, false);
  assert.equal(storage.items.size, 0);
  assert.equal(credentials.calls.length, 0);
});

test('패스키를 쓸 수 있는 화면인지 가린다', () => {
  const ready = { url: URL_BASE, rpId: 'localhost', credentials: {}, embedded: false };

  assert.equal(passkeySupport(ready), 'ready');
  assert.equal(passkeySupport({ ...ready, url: '' }), 'disconnected');
  assert.equal(passkeySupport({ ...ready, credentials: undefined }), 'unsupported');
  // 다른 화면 안에 넣어 띄운 것이면 브라우저가 패스키를 내주지 않는다.
  assert.equal(passkeySupport({ ...ready, embedded: true }), 'unsupported');
  // 숫자 주소는 패스키를 묶을 이름이 될 수 없다.
  assert.equal(passkeySupport({ ...ready, rpId: '127.0.0.1' }), 'bad-host');
  assert.equal(passkeySupport({ ...ready, rpId: '[::1]' }), 'bad-host');
});

test('쓸 수 없는 화면에서는 기기를 부르지 않고 까닭을 알려 준다', async () => {
  const { options, credentials } = await setup();
  const passkey = createPasskey({ ...options, rpId: '127.0.0.1' });

  assert.equal(passkey.support, 'bad-host');
  const verdict = await passkey.register();

  assert.equal(verdict.success, false);
  assert.equal(verdict.code, 'bad-host');
  assert.match(verdict.message ?? '', /localhost/);
  assert.equal(credentials.calls.length, 0);
});

test('패널에 패스키의 상태를 적는다', () => {
  assert.equal(describePasskeyState('ready', true), '이 브라우저에 패스키가 등록되어 있습니다.');
  assert.equal(describePasskeyState('ready', false), '등록한 패스키가 없습니다. 잠기기 전에 등록해 두세요.');
  assert.match(describePasskeyState('disconnected', false), /서버가 연결되어 있지 않아/);
  assert.match(describePasskeyState('unsupported', false), /이 화면에서는 패스키를 쓸 수 없습니다/);
  assert.match(describePasskeyState('bad-host', true), /localhost/);
});
