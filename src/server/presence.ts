// 패스키(WebAuthn)로 "지금 이 기기 앞에 사람이 있다"를 확인한다.
// 패스키 서명은 기기가 지문, 얼굴, 기기 암호로 사람을 확인한 뒤에만 나온다. 화면을 보고 눌러 주는
// 에이전트는 운영체제가 띄우는 그 확인 창을 대신 통과할 수 없다. 사람 확인(Turnstile)이 브라우저 환경을
// 보는 것과 달리, 누가 조종하는지가 아니라 사람이 손을 댔는지를 묻는다.
//
// 서버에 저장소를 두지 않는다 (Cloudflare Worker 하나로 돌린다):
//  - 도전값은 서버가 비밀 값으로 서명한 글이다. 검증할 때 서명과 만료 시각만 본다.
//  - 등록한 기기의 공개 키는 서버가 봉인(서명)해 화면에 돌려주고, 화면이 간직했다가 확인할 때 다시 낸다.
//
// 그래서 여기서 하지 못하는 것 (실제 서비스에서는 LMS 백엔드가 맡는다):
//  - 등록을 수강생에게 묶기. 지금은 누구든 새 기기를 등록할 수 있다. 스크립트를 돌릴 수 있는 쪽은
//    키를 지어내 등록하고 통과할 수 있다. 등록은 본인 인증을 마친 수강 신청 때 서버가 계정에 묶어 저장해야 한다.
//  - 도전값을 한 번만 쓰게 하기. 지금은 2분 안에는 같은 응답을 다시 낼 수 있다.
//  - 통과를 서버의 잠금 상태에 반영하기. 지금은 화면이 답을 듣고 스스로 잠금을 푼다.
import { type Bytes, decode, encode } from './base64url.ts';

export interface PresenceConfig {
  /** 도전값과 등록 기록을 서명하는 비밀 값 */
  secret: string;
  /** 응답을 받아 줄 화면의 출처 (예: https://kimhg1995.github.io) */
  origins: readonly string[];
  /** 패스키를 묶어 둘 서비스 이름(RP ID). 화면의 호스트 이름이다 */
  rpIds: readonly string[];
  now?: () => number;
}

/** 서버가 봉인해 화면에 맡겨 두는 등록 기록 */
export interface SealedCredential {
  /** 자격 증명 번호 */
  id: string;
  /** 공개 키 (SPKI) */
  publicKey: string;
  /** 서명 방식. -7 은 ES256, -257 은 RS256 */
  algorithm: number;
  rpId: string;
  /** 위 값들에 대한 서버의 서명 */
  seal: string;
}

export type PresenceFailure = { success: false; code: string };
export type RegistrationResult = { success: true; credential: SealedCredential } | PresenceFailure;
export type AssertionResult = { success: true } | PresenceFailure;

/** 도전값이 살아 있는 시간 */
export const CHALLENGE_TTL = 120_000;

const USER_PRESENT = 0x01;
const USER_VERIFIED = 0x04;
const ATTESTED = 0x40;
/** 인증 데이터의 머리: 서비스 이름의 해시 32, 표시 1, 서명 횟수 4 */
const HEAD = 37;

const subtle = crypto.subtle;
const utf8 = new TextEncoder();
const fail = (code: string): PresenceFailure => ({ success: false, code });

function macKey(secret: string): Promise<CryptoKey> {
  return subtle.importKey('raw', utf8.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** 쓰임새(purpose)를 함께 서명해서, 도전값의 서명을 등록 기록의 봉인으로 돌려쓸 수 없게 한다. */
async function signText(secret: string, purpose: string, payload: string): Promise<string> {
  const key = await macKey(secret);
  return encode(new Uint8Array(await subtle.sign('HMAC', key, utf8.encode(`${purpose}|${payload}`))));
}

async function checkText(secret: string, purpose: string, payload: string, signature: string): Promise<boolean> {
  const bytes = decode(signature);
  if (!bytes) return false;
  const key = await macKey(secret);
  // subtle.verify 는 걸린 시간으로 값을 짐작할 수 없게 비교한다.
  return subtle.verify('HMAC', key, bytes, utf8.encode(`${purpose}|${payload}`));
}

/** 서버가 서명한 도전값을 낸다: 임의 값, 만료 시각, 서명 */
export async function issueChallenge(config: PresenceConfig): Promise<string> {
  const nonce = encode(crypto.getRandomValues(new Uint8Array(16)));
  const expires = (config.now?.() ?? Date.now()) + CHALLENGE_TTL;
  const payload = `${nonce}.${expires}`;
  return `${payload}.${await signText(config.secret, 'challenge', payload)}`;
}

async function checkChallenge(challenge: string, config: PresenceConfig): Promise<string | null> {
  const parts = challenge.split('.');
  if (parts.length !== 3) return 'challenge-invalid';
  const [nonce, expires, signature] = parts as [string, string, string];
  if (!(await checkText(config.secret, 'challenge', `${nonce}.${expires}`, signature))) return 'challenge-invalid';
  if ((config.now?.() ?? Date.now()) > Number(expires)) return 'challenge-expired';
  return null;
}

function sealPayload(credential: Omit<SealedCredential, 'seal'>): string {
  return [credential.id, credential.publicKey, credential.algorithm, credential.rpId].join('.');
}

/** DER 로 적힌 ECDSA 서명(WebAuthn 이 주는 모양)을 두 수를 이어 붙인 64바이트(WebCrypto 가 받는 모양)로 바꾼다. */
export function derToRaw(der: Uint8Array): Bytes | null {
  if (der[0] !== 0x30 || der[1] !== der.length - 2) return null;
  const raw = new Uint8Array(64);
  let offset = 2;
  for (const slot of [0, 32]) {
    if (der[offset] !== 0x02) return null;
    const length = der[offset + 1];
    if (length === undefined || length === 0 || offset + 2 + length > der.length) return null;
    let value = der.subarray(offset + 2, offset + 2 + length);
    while (value.length > 1 && value[0] === 0) value = value.subarray(1);
    if (value.length > 32) return null;
    raw.set(value, slot + 32 - value.length);
    offset += 2 + length;
  }
  return offset === der.length ? raw : null;
}

async function importKey(publicKey: Bytes, algorithm: number): Promise<CryptoKey | null> {
  const params =
    algorithm === -7
      ? { name: 'ECDSA', namedCurve: 'P-256' }
      : algorithm === -257
        ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
        : null;
  if (!params) return null;
  try {
    return await subtle.importKey('spki', publicKey, params, false, ['verify']);
  } catch {
    return null;
  }
}

const SUPPORTED = new Set([-7, -257]);

interface ClientData {
  type: string;
  challenge: string;
  origin: string;
  crossOrigin: boolean;
}

/** 브라우저가 적어 준 요청 정보(clientDataJSON)를 읽는다. */
function readClientData(bytes: Bytes): ClientData | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const { type, challenge, origin, crossOrigin } = parsed as Record<string, unknown>;
  if (typeof type !== 'string' || typeof challenge !== 'string' || typeof origin !== 'string') return null;
  const signed = decode(challenge);
  if (!signed) return null;
  return { type, challenge: new TextDecoder().decode(signed), origin, crossOrigin: crossOrigin === true };
}

function bytesOf(value: unknown): Bytes | null {
  return typeof value === 'string' ? decode(value) : null;
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

/**
 * 등록과 확인이 함께 보는 것: 요청의 종류, 서버가 낸 도전값인지, 받은 화면, 서비스 이름, 사람을 확인했는지.
 * 문제가 없으면 인증 데이터가 가리키는 서비스 이름(RP ID)을 준다.
 */
async function checkCeremony(
  type: string,
  client: ClientData,
  data: Bytes,
  config: PresenceConfig,
): Promise<{ rpId: string } | PresenceFailure> {
  if (client.type !== type) return fail('type-mismatch');
  const challengeError = await checkChallenge(client.challenge, config);
  if (challengeError) return fail(challengeError);
  // 다른 사이트가 틀(iframe) 안에 넣어 받아 낸 응답도 받지 않는다.
  if (!config.origins.includes(client.origin) || client.crossOrigin) return fail('origin-mismatch');

  const hash = data.subarray(0, 32);
  let rpId: string | null = null;
  for (const candidate of config.rpIds) {
    if (same(hash, new Uint8Array(await subtle.digest('SHA-256', utf8.encode(candidate))))) rpId = candidate;
  }
  if (rpId === null) return fail('rp-mismatch');

  const flags = data[32] ?? 0;
  if (!(flags & USER_PRESENT)) return fail('user-not-present');
  if (!(flags & USER_VERIFIED)) return fail('user-not-verified');
  return { rpId };
}

/** 새 패스키의 등록 응답을 확인하고, 공개 키를 봉인해 돌려준다. */
export async function verifyRegistration(input: unknown, config: PresenceConfig): Promise<RegistrationResult> {
  if (typeof input !== 'object' || input === null) return fail('bad-request');
  const fields = input as Record<string, unknown>;
  const clientBytes = bytesOf(fields.clientDataJSON);
  const data = bytesOf(fields.authenticatorData);
  const id = bytesOf(fields.credentialId);
  const publicKey = bytesOf(fields.publicKey);
  const { algorithm } = fields;
  if (!clientBytes || !data || data.length < HEAD || !id || !publicKey || typeof algorithm !== 'number') {
    return fail('bad-request');
  }
  const client = readClientData(clientBytes);
  if (!client) return fail('bad-request');

  const ceremony = await checkCeremony('webauthn.create', client, data, config);
  if ('success' in ceremony) return ceremony;

  // 인증 데이터에 새 자격 증명이 실려 있어야 하고, 그 번호가 보낸 번호와 같아야 한다.
  if (!((data[32] ?? 0) & ATTESTED)) return fail('attestation-missing');
  const length = ((data[HEAD + 16] ?? 0) << 8) | (data[HEAD + 17] ?? 0);
  const attested = data.subarray(HEAD + 18, HEAD + 18 + length);
  if (data.length < HEAD + 18 + length || !same(attested, id)) return fail('credential-mismatch');

  if (!SUPPORTED.has(algorithm)) return fail('algorithm-unsupported');
  if (!(await importKey(publicKey, algorithm))) return fail('key-invalid');

  const record = { id: encode(id), publicKey: encode(publicKey), algorithm, rpId: ceremony.rpId };
  return { success: true, credential: { ...record, seal: await signText(config.secret, 'credential', sealPayload(record)) } };
}

function readCredential(value: unknown): SealedCredential | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, publicKey, algorithm, rpId, seal } = value as Record<string, unknown>;
  if (typeof id !== 'string' || typeof publicKey !== 'string' || typeof algorithm !== 'number') return null;
  if (typeof rpId !== 'string' || typeof seal !== 'string') return null;
  return { id, publicKey, algorithm, rpId, seal };
}

/** 등록해 둔 패스키로 서명한 본인 확인 응답을 검증한다. */
export async function verifyAssertion(input: unknown, config: PresenceConfig): Promise<AssertionResult> {
  if (typeof input !== 'object' || input === null) return fail('bad-request');
  const fields = input as Record<string, unknown>;
  const credential = readCredential(fields.credential);
  const clientBytes = bytesOf(fields.clientDataJSON);
  const data = bytesOf(fields.authenticatorData);
  const signature = bytesOf(fields.signature);
  if (!credential || !clientBytes || !data || data.length < HEAD || !signature) return fail('bad-request');
  const client = readClientData(clientBytes);
  if (!client) return fail('bad-request');

  // 서버가 봉인한 등록 기록이어야 한다. 공개 키를 바꿔 끼운 기록은 여기서 걸린다.
  if (!(await checkText(config.secret, 'credential', sealPayload(credential), credential.seal))) {
    return fail('credential-invalid');
  }
  const publicKey = decode(credential.publicKey);
  const key = publicKey && (await importKey(publicKey, credential.algorithm));
  if (!key) return fail('credential-invalid');

  const ceremony = await checkCeremony('webauthn.get', client, data, config);
  if ('success' in ceremony) return ceremony;
  if (ceremony.rpId !== credential.rpId) return fail('rp-mismatch');

  // 서명한 내용은 인증 데이터에 요청 정보의 해시를 이은 것이다.
  const digest = new Uint8Array(await subtle.digest('SHA-256', clientBytes));
  const message = new Uint8Array(data.length + digest.length);
  message.set(data);
  message.set(digest, data.length);

  let valid = false;
  if (credential.algorithm === -7) {
    const raw = derToRaw(signature);
    valid = raw !== null && (await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, raw, message));
  } else {
    valid = await subtle.verify('RSASSA-PKCS1-v1_5', key, signature, message);
  }
  return valid ? { success: true } : fail('signature-invalid');
}
