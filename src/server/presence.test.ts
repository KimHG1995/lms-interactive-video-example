import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decode, encode } from './base64url.ts';
import {
  AT,
  type Authenticator,
  UP,
  UV,
  authenticatorData,
  clientData as rawClientData,
  makeAuthenticator,
  rawToDer,
  sign,
  text,
} from './fakeAuthenticator.ts';
import {
  type PresenceConfig,
  type SealedCredential,
  derToRaw,
  issueChallenge,
  verifyAssertion,
  verifyRegistration,
} from './presence.ts';

const RP = 'kimhg1995.github.io';
const ORIGIN = 'https://kimhg1995.github.io';

/** 시각을 마음대로 돌릴 수 있는 설정 */
function setup(overrides: Partial<PresenceConfig> = {}) {
  const clock = { now: 1_800_000_000_000 };
  const config: PresenceConfig = {
    secret: 'test-only-secret-value',
    origins: [ORIGIN],
    rpIds: [RP],
    now: () => clock.now,
    ...overrides,
  };
  return { config, clock };
}

/** 요청 정보. 도전값(글)은 브라우저가 바이트로 받아 적는다. */
function clientData(type: string, challenge: string, origin = ORIGIN, extra: Record<string, unknown> = {}) {
  return rawClientData(type, text(challenge), origin, extra);
}

/** 기기를 등록해 서버가 봉인한 기록을 받는다. */
async function register(device: Authenticator, config: PresenceConfig, flags = UP | UV | AT) {
  const challenge = await issueChallenge(config);
  return verifyRegistration(
    {
      clientDataJSON: encode(clientData('webauthn.create', challenge)),
      authenticatorData: encode(await authenticatorData(RP, flags, device.id)),
      credentialId: encode(device.id),
      publicKey: encode(device.publicKey),
      algorithm: device.algorithm,
    },
    config,
  );
}

async function registered(device: Authenticator, config: PresenceConfig): Promise<SealedCredential> {
  const result = await register(device, config);
  assert.equal(result.success, true);
  if (!result.success) throw new Error('등록 실패');
  return result.credential;
}

interface AssertOptions {
  flags?: number;
  origin?: string;
  rpId?: string;
  type?: string;
  challenge?: string;
  extra?: Record<string, unknown>;
}

/** 등록한 기기로 본인 확인 응답을 지어낸다. */
async function assertion(device: Authenticator, credential: SealedCredential, config: PresenceConfig, options: AssertOptions = {}) {
  const challenge = options.challenge ?? (await issueChallenge(config));
  const data = await authenticatorData(options.rpId ?? RP, options.flags ?? UP | UV);
  const clientDataJSON = clientData(options.type ?? 'webauthn.get', challenge, options.origin, options.extra);
  return {
    credential,
    clientDataJSON: encode(clientDataJSON),
    authenticatorData: encode(data),
    signature: encode(await sign(device, data, clientDataJSON)),
  };
}

test('등록한 기기가 서버의 도전값에 서명해 오면 본인 확인을 통과시킨다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);

  assert.equal(credential.id, encode(device.id));
  assert.equal(credential.rpId, RP);
  assert.deepEqual(await verifyAssertion(await assertion(device, credential, config), config), { success: true });
});

test('RSA 키를 쓰는 기기(Windows Hello 등)도 받는다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator(-257);
  const credential = await registered(device, config);

  assert.deepEqual(await verifyAssertion(await assertion(device, credential, config), config), { success: true });
});

test('다른 기기의 키로 서명한 응답은 거절한다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const other = await makeAuthenticator();
  const credential = await registered(device, config);

  const forged = await assertion(other, credential, config);

  assert.deepEqual(await verifyAssertion(forged, config), { success: false, code: 'signature-invalid' });
});

test('서명한 뒤에 내용을 고친 응답은 거절한다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);
  const good = await assertion(device, credential, config);
  const data = decode(good.authenticatorData)!;
  data[33] = 9; // 서명 횟수를 고친다

  assert.deepEqual(await verifyAssertion({ ...good, authenticatorData: encode(data) }, config), {
    success: false,
    code: 'signature-invalid',
  });
});

test('서버가 내지 않은 도전값에 서명한 응답은 거절한다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);

  const made = await assertion(device, credential, config, { challenge: 'bm9uY2U.9999999999999.bWFj' });
  assert.deepEqual(await verifyAssertion(made, config), { success: false, code: 'challenge-invalid' });

  // 다른 비밀 값으로 낸 도전값도 마찬가지다.
  const foreign = await issueChallenge({ ...config, secret: 'another-secret' });
  const signed = await assertion(device, credential, config, { challenge: foreign });
  assert.deepEqual(await verifyAssertion(signed, config), { success: false, code: 'challenge-invalid' });
});

test('도전값은 2분이 지나면 받지 않는다', async () => {
  const { config, clock } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);
  const response = await assertion(device, credential, config);

  clock.now += 119_000;
  assert.deepEqual(await verifyAssertion(response, config), { success: true });
  clock.now += 2000;
  assert.deepEqual(await verifyAssertion(response, config), { success: false, code: 'challenge-expired' });
});

test('만료 시각을 고친 도전값은 받지 않는다', async () => {
  const { config, clock } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);
  const [nonce, , mac] = (await issueChallenge(config)).split('.');
  clock.now += 600_000;

  const stretched = await assertion(device, credential, config, { challenge: `${nonce}.${clock.now + 60_000}.${mac}` });

  assert.deepEqual(await verifyAssertion(stretched, config), { success: false, code: 'challenge-invalid' });
});

test('다른 화면에서 받은 응답은 거절한다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);

  const phished = await assertion(device, credential, config, { origin: 'https://evil.example' });
  assert.deepEqual(await verifyAssertion(phished, config), { success: false, code: 'origin-mismatch' });

  const framed = await assertion(device, credential, config, { extra: { crossOrigin: true } });
  assert.deepEqual(await verifyAssertion(framed, config), { success: false, code: 'origin-mismatch' });
});

test('다른 서비스용으로 만든 응답은 거절한다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);

  const other = await assertion(device, credential, config, { rpId: 'evil.example' });

  assert.deepEqual(await verifyAssertion(other, config), { success: false, code: 'rp-mismatch' });
});

test('기기가 사람을 확인하지 않은 응답은 거절한다 (지문, 얼굴, 기기 암호)', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);

  const touched = await assertion(device, credential, config, { flags: UP });
  assert.deepEqual(await verifyAssertion(touched, config), { success: false, code: 'user-not-verified' });

  const silent = await assertion(device, credential, config, { flags: UV });
  assert.deepEqual(await verifyAssertion(silent, config), { success: false, code: 'user-not-present' });
});

test('등록할 때 받은 응답을 본인 확인에 다시 쓸 수 없다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);

  const replayed = await assertion(device, credential, config, { type: 'webauthn.create' });

  assert.deepEqual(await verifyAssertion(replayed, config), { success: false, code: 'type-mismatch' });
});

test('서버가 봉인하지 않았거나 고친 등록 기록은 받지 않는다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const attacker = await makeAuthenticator();
  const credential = await registered(device, config);

  // 공개 키를 자기 것으로 바꿔 끼우고 자기 키로 서명한다.
  const swapped = { ...credential, publicKey: encode(attacker.publicKey) };
  assert.deepEqual(await verifyAssertion(await assertion(attacker, swapped, config), config), {
    success: false,
    code: 'credential-invalid',
  });

  // 비밀 값이 바뀐 뒤(서버를 다시 띄운 뒤)의 옛 기록도 받지 않는다.
  const rotated = { ...config, secret: 'rotated-secret' };
  assert.deepEqual(await verifyAssertion(await assertion(device, credential, rotated), rotated), {
    success: false,
    code: 'credential-invalid',
  });
});

test('등록: 사람을 확인하지 않았거나 자격 증명 정보가 없는 응답은 받지 않는다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();

  assert.deepEqual(await register(device, config, UP | AT), { success: false, code: 'user-not-verified' });
  assert.deepEqual(await register(device, config, UP | UV), { success: false, code: 'attestation-missing' });
});

test('등록: 응답 속의 자격 증명 번호와 보낸 번호가 다르면 받지 않는다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const challenge = await issueChallenge(config);

  const result = await verifyRegistration(
    {
      clientDataJSON: encode(clientData('webauthn.create', challenge)),
      authenticatorData: encode(await authenticatorData(RP, UP | UV | AT, device.id)),
      credentialId: encode(crypto.getRandomValues(new Uint8Array(16))),
      publicKey: encode(device.publicKey),
      algorithm: -7,
    },
    config,
  );

  assert.deepEqual(result, { success: false, code: 'credential-mismatch' });
});

test('등록: 모르는 서명 방식과 읽을 수 없는 공개 키는 받지 않는다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const base = async () => ({
    clientDataJSON: encode(clientData('webauthn.create', await issueChallenge(config))),
    authenticatorData: encode(await authenticatorData(RP, UP | UV | AT, device.id)),
    credentialId: encode(device.id),
    publicKey: encode(device.publicKey),
    algorithm: -7,
  });

  assert.deepEqual(await verifyRegistration({ ...(await base()), algorithm: -8 }, config), {
    success: false,
    code: 'algorithm-unsupported',
  });
  assert.deepEqual(await verifyRegistration({ ...(await base()), publicKey: encode(new Uint8Array([1, 2, 3])) }, config), {
    success: false,
    code: 'key-invalid',
  });
});

test('모양이 맞지 않는 값은 검증하지 않고 거절한다', async () => {
  const { config } = setup();
  const device = await makeAuthenticator();
  const credential = await registered(device, config);
  const good = await assertion(device, credential, config);

  for (const broken of [
    { ...good, clientDataJSON: '!!!not base64!!!' },
    { ...good, clientDataJSON: encode(text('not json')) },
    { ...good, authenticatorData: encode(new Uint8Array(10)) },
    { ...good, signature: 12345 },
    { ...good, credential: null },
    { ...good, credential: { ...credential, seal: 7 } },
  ]) {
    assert.deepEqual(await verifyAssertion(broken, config), { success: false, code: 'bad-request' });
  }
});

test('DER 로 적은 서명을 두 수를 이어 붙인 64바이트로 바꾼다', () => {
  const r = new Uint8Array(32).fill(0x11);
  const s = new Uint8Array(32).fill(0x22);
  assert.deepEqual(derToRaw(rawToDer(new Uint8Array([...r, ...s]))), new Uint8Array([...r, ...s]));

  // 맨 앞 비트가 켜진 수는 DER 에서 0 이 하나 붙고, 앞이 0 인 수는 짧게 적힌다.
  const high = new Uint8Array(32).fill(0xff);
  const short = new Uint8Array(32);
  short[31] = 5;
  assert.deepEqual(derToRaw(rawToDer(new Uint8Array([...high, ...short]))), new Uint8Array([...high, ...short]));

  assert.equal(derToRaw(new Uint8Array([0x30, 2, 1, 2])), null);
  assert.equal(derToRaw(new Uint8Array([])), null);
});
