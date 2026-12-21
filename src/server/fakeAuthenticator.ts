// 테스트에서만 쓴다. 패스키를 가진 기기와, 그 기기를 부르는 브라우저(navigator.credentials)를 흉내 낸다.
// 실제 기기처럼 키를 만들어 서명하므로, 서버의 검증 코드를 처음부터 끝까지 그대로 태울 수 있다.
import { encode } from './base64url.ts';

type Bytes = Uint8Array<ArrayBuffer>;

const subtle = crypto.subtle;
export const UP = 0x01;
export const UV = 0x04;
export const AT = 0x40;
export const text = (value: string): Bytes => new TextEncoder().encode(value);

/** 패스키 하나를 가진 기기. -7 은 ES256, -257 은 RS256 */
export async function makeAuthenticator(algorithm: -7 | -257 = -7) {
  const keys =
    algorithm === -7
      ? await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
      : await subtle.generateKey(
          { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
          true,
          ['sign', 'verify'],
        );
  const publicKey = new Uint8Array(await subtle.exportKey('spki', keys.publicKey));
  const id = crypto.getRandomValues(new Uint8Array(16));
  return { algorithm, id, publicKey, keys };
}
export type Authenticator = Awaited<ReturnType<typeof makeAuthenticator>>;

export async function authenticatorData(rpId: string, flags: number, attested?: Uint8Array): Promise<Bytes> {
  const hash = new Uint8Array(await subtle.digest('SHA-256', text(rpId)));
  const head = [...hash, flags, 0, 0, 0, 0];
  if (!attested) return new Uint8Array(head);
  // AAGUID 16바이트, 자격 증명 번호의 길이와 값, 그 뒤는 COSE 공개 키 자리다 (서버는 읽지 않는다).
  return new Uint8Array([...head, ...new Uint8Array(16), attested.length >> 8, attested.length & 255, ...attested, 0xa5, 1, 2, 3]);
}

/** 브라우저가 적어 주는 요청 정보. challenge 는 서버가 낸 도전값의 바이트다. */
export function clientData(
  type: string,
  challenge: Uint8Array,
  origin: string,
  extra: Record<string, unknown> = {},
): Bytes {
  return text(JSON.stringify({ type, challenge: encode(challenge), origin, crossOrigin: false, ...extra }));
}

/** 두 수를 이어 붙인 64바이트 서명을 WebAuthn 이 주는 DER 모양으로 바꾼다. */
export function rawToDer(raw: Uint8Array): Bytes {
  const integer = (bytes: Uint8Array) => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start += 1;
    let value = [...bytes.slice(start)];
    if ((value[0] ?? 0) & 0x80) value = [0, ...value];
    return [0x02, value.length, ...value];
  };
  const r = integer(raw.slice(0, 32));
  const s = integer(raw.slice(32));
  return new Uint8Array([0x30, r.length + s.length, ...r, ...s]);
}

export async function sign(device: Authenticator, data: Bytes, clientDataJSON: Bytes): Promise<Bytes> {
  const digest = new Uint8Array(await subtle.digest('SHA-256', clientDataJSON));
  const message = new Uint8Array([...data, ...digest]);
  if (device.algorithm === -7) {
    const raw = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, device.keys.privateKey, message);
    return rawToDer(new Uint8Array(raw));
  }
  return new Uint8Array(await subtle.sign('RSASSA-PKCS1-v1_5', device.keys.privateKey, message));
}

function bytesOf(source: BufferSource): Bytes {
  return source instanceof ArrayBuffer
    ? new Uint8Array(source)
    : new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
}

export interface FakeCredentialsOptions {
  /** 사용자가 확인 창을 닫거나 시간이 지난 것처럼 거절한다 */
  deny?: boolean;
  /** 기기가 붙이는 표시. 기본은 사람이 있고(UP) 사람을 확인함(UV) */
  flags?: number;
}

/** 이 기기를 부르는 navigator.credentials 를 흉내 낸다. 받은 요청은 calls 에 적어 둔다. */
export function fakeCredentials(device: Authenticator, origin: string, options: FakeCredentialsOptions = {}) {
  const calls: { kind: 'create' | 'get'; publicKey: Record<string, unknown> }[] = [];
  const refuse = () => new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError');
  // 테스트가 도중에 바꿀 수 있게, 부를 때마다 읽는다.
  const flags = () => options.flags ?? UP | UV;

  return {
    calls,
    options,
    async create(request?: CredentialCreationOptions): Promise<Credential | null> {
      const publicKey = request?.publicKey;
      if (!publicKey) throw new TypeError('publicKey 가 없습니다.');
      calls.push({ kind: 'create', publicKey: publicKey as unknown as Record<string, unknown> });
      if (options.deny) throw refuse();
      const data = await authenticatorData(publicKey.rp.id ?? '', flags() | AT, device.id);
      const json = clientData('webauthn.create', bytesOf(publicKey.challenge), origin);
      return {
        id: encode(device.id),
        type: 'public-key',
        rawId: device.id.buffer,
        response: {
          clientDataJSON: json.buffer,
          getAuthenticatorData: () => data.buffer,
          getPublicKey: () => device.publicKey.buffer,
          getPublicKeyAlgorithm: () => device.algorithm,
        },
      } as unknown as Credential;
    },
    async get(request?: CredentialRequestOptions): Promise<Credential | null> {
      const publicKey = request?.publicKey;
      if (!publicKey) throw new TypeError('publicKey 가 없습니다.');
      calls.push({ kind: 'get', publicKey: publicKey as unknown as Record<string, unknown> });
      const known = (publicKey.allowCredentials ?? []).some(
        (allowed) => encode(bytesOf(allowed.id)) === encode(device.id),
      );
      if (options.deny || !known) throw refuse();
      const data = await authenticatorData(publicKey.rpId ?? '', flags());
      const json = clientData('webauthn.get', bytesOf(publicKey.challenge), origin);
      const signature = await sign(device, data, json);
      return {
        id: encode(device.id),
        type: 'public-key',
        rawId: device.id.buffer,
        response: { clientDataJSON: json.buffer, authenticatorData: data.buffer, signature: signature.buffer },
      } as unknown as Credential;
    },
  };
}
