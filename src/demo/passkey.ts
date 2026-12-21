// 패스키(WebAuthn)로 하는 본인 확인의 화면 쪽. 누적 잠금을 풀 때 쓴다 (player/lockOverlay.ts 의 identity).
// 기기를 불러 서명을 받고(navigator.credentials), 서버에 보내 검증받는다 (src/server/presenceEndpoint.ts).
//
// 등록 기록은 서버가 봉인해 준 것을 이 브라우저(localStorage)에 간직한다. 예제에는 수강생 계정이 없어서다.
// 실제 서비스에서는 본인 인증을 마친 수강 신청 때 등록하고, LMS 백엔드가 수강생 계정에 묶어 저장한다.
import type { IdentityVerdict } from '../player/lockOverlay.ts';
import { decode, encode as toText } from '../server/base64url.ts';
import type { SealedCredential } from '../server/presence.ts';

/**
 * 이 화면에서 패스키를 쓸 수 있는지.
 * disconnected 는 검증해 줄 서버가 없는 것, unsupported 는 브라우저가 내주지 않는 것,
 * bad-host 는 주소가 숫자(127.0.0.1 등)라 패스키를 묶을 이름이 못 되는 것이다.
 */
export type PasskeySupport = 'ready' | 'disconnected' | 'unsupported' | 'bad-host';

type CredentialStore = Pick<CredentialsContainer, 'create' | 'get'>;
type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface PasskeyOptions {
  /** 본인 확인 주소 (…/presence). 비어 있으면 쓸 수 없다 */
  url: string;
  /** 패스키를 묶어 둘 서비스 이름. 화면의 호스트 이름이다 */
  rpId: string;
  /** 다른 화면 안에 넣어 띄운 것인지 */
  embedded?: boolean;
  credentials?: CredentialStore;
  storage?: KeyValueStore;
  fetcher?: typeof fetch;
}

export interface Passkey {
  readonly support: PasskeySupport;
  /** 이 브라우저에 등록 기록이 있는지 */
  readonly registered: boolean;
  /** 새 패스키를 만들어 등록한다 */
  register(): Promise<IdentityVerdict>;
  /** 등록해 둔 패스키로 본인 확인을 한다 */
  confirm(): Promise<IdentityVerdict>;
  /** 등록 기록을 지운다 (기기에 만든 패스키는 남는다) */
  forget(): void;
}

const STORAGE_KEY = 'lms-passkey';
const RP_NAME = 'LMS 인터랙티브 비디오 예제';
const TIMEOUT = 60_000;

const MESSAGES: Record<string, string> = {
  'not-registered': '이 기기에 등록한 패스키가 없습니다. 수강 전에 등록해 두어야 합니다. 운영자에게 문의해 주세요.',
  cancelled: '본인 확인을 취소했거나 시간이 지났습니다. 다시 시도해 주세요.',
  unreachable: '본인 확인 서버에 닿지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
  'credential-invalid': '등록 기록이 더는 유효하지 않습니다. 패스키를 다시 등록해야 합니다. 운영자에게 문의해 주세요.',
  'user-not-verified': '기기가 사람을 확인하지 않았습니다. 지문, 얼굴, 기기 암호로 확인해 주세요.',
  'challenge-expired': '확인 시간이 지났습니다. 다시 시도해 주세요.',
  'algorithm-unsupported': '이 기기의 패스키는 지원하지 않는 방식입니다.',
  'presence-unavailable': '본인 확인 서버가 준비되어 있지 않습니다.',
  disconnected: '본인 확인 서버가 연결되어 있지 않습니다.',
  unsupported: '이 화면에서는 패스키를 쓸 수 없습니다.',
  'bad-host': '숫자로 된 주소에서는 패스키를 쓸 수 없습니다. localhost 주소로 열어 주세요.',
};
const FALLBACK = '본인 확인을 마치지 못했습니다. 다시 시도해 주세요.';

/** 실패의 까닭을 화면에 보일 말로 바꾼다. */
export function describePasskeyFailure(code: string): string {
  return MESSAGES[code] ?? FALLBACK;
}

const STATES: Record<Exclude<PasskeySupport, 'ready'>, string> = {
  disconnected: '본인 확인 서버가 연결되어 있지 않아 패스키를 쓸 수 없습니다.',
  unsupported: '이 화면에서는 패스키를 쓸 수 없습니다 (다른 화면 안에 넣어 띄웠거나 브라우저가 지원하지 않음).',
  'bad-host': '숫자로 된 주소에서는 패스키를 쓸 수 없습니다. localhost 주소로 열어 주세요.',
};

/** 패널에 적을 패스키의 상태 */
export function describePasskeyState(support: PasskeySupport, registered: boolean): string {
  if (support !== 'ready') return STATES[support];
  return registered ? '이 브라우저에 패스키가 등록되어 있습니다.' : '등록한 패스키가 없습니다. 잠기기 전에 등록해 두세요.';
}

const failure = (code: string): IdentityVerdict => ({ success: false, code, message: describePasskeyFailure(code) });

export function passkeySupport(options: {
  url: string;
  rpId: string;
  credentials: unknown;
  embedded: boolean;
}): PasskeySupport {
  if (!options.url) return 'disconnected';
  if (!options.credentials || options.embedded) return 'unsupported';
  if (/^\d+(\.\d+){3}$/.test(options.rpId) || options.rpId.includes(':')) return 'bad-host';
  return 'ready';
}

/** 서버에 닿지 못했거나 답을 읽지 못한 것 */
class Unreachable extends Error {}

const encode = (buffer: ArrayBuffer): string => toText(new Uint8Array(buffer));

function browserCredentials(): CredentialStore | undefined {
  return typeof navigator !== 'undefined' && typeof PublicKeyCredential !== 'undefined' ? navigator.credentials : undefined;
}

function browserStorage(): KeyValueStore | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    // 틀(sandbox) 안에서는 저장소를 내주지 않는다.
    return undefined;
  }
}

function readStored(storage: KeyValueStore | undefined): SealedCredential | null {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { id, publicKey, algorithm, rpId, seal } = parsed as Record<string, unknown>;
    if (typeof id !== 'string' || typeof publicKey !== 'string' || typeof algorithm !== 'number') return null;
    if (typeof rpId !== 'string' || typeof seal !== 'string') return null;
    return { id, publicKey, algorithm, rpId, seal };
  } catch {
    return null;
  }
}

export function createPasskey(options: PasskeyOptions): Passkey {
  const { rpId, fetcher = fetch } = options;
  const url = options.url.replace(/\/+$/, '');
  const credentials = options.credentials ?? browserCredentials();
  const storage = options.storage ?? browserStorage();
  const support = passkeySupport({ url, rpId, credentials, embedded: options.embedded ?? false });
  let stored = readStored(storage);

  async function ask(step: string, body: unknown): Promise<Record<string, unknown>> {
    try {
      const response = await fetcher(`${url}/${step}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const answer: unknown = await response.json();
      if (typeof answer !== 'object' || answer === null) throw new Unreachable();
      return answer as Record<string, unknown>;
    } catch {
      throw new Unreachable();
    }
  }

  /** 서버가 실패로 답했으면 그 까닭을 준다. */
  function refusal(answer: Record<string, unknown>): string | null {
    if (answer.success === true) return null;
    const code = Array.isArray(answer.errorCodes) ? answer.errorCodes[0] : undefined;
    return typeof code === 'string' ? code : 'rejected';
  }

  async function challenge(): Promise<Uint8Array<ArrayBuffer> | string> {
    const answer = await ask('challenge', {});
    const refused = refusal(answer);
    if (refused) return refused;
    if (typeof answer.challenge !== 'string') throw new Unreachable();
    // 도전값(글)을 바이트로 넘긴다. 기기가 이 바이트에 서명하고, 서버는 그 글의 서명과 만료 시각을 본다.
    return new TextEncoder().encode(answer.challenge);
  }

  function forget() {
    stored = null;
    storage?.removeItem(STORAGE_KEY);
  }

  /** 쓸 수 없게 된 등록 기록을 버리고, 다시 등록하라고 알린다. */
  function discard(): IdentityVerdict {
    forget();
    return failure('credential-invalid');
  }

  /** 기기와 서버를 오가는 일을 하고, 도중에 난 오류를 실패로 바꾼다. */
  async function attempt(task: () => Promise<IdentityVerdict>): Promise<IdentityVerdict> {
    if (support !== 'ready' || !credentials) return failure(support === 'ready' ? 'unsupported' : support);
    try {
      return await task();
    } catch (error) {
      if (error instanceof Unreachable) return failure('unreachable');
      const name = error instanceof Error ? error.name : '';
      if (name === 'SecurityError') return failure('bad-host');
      if (name === 'NotSupportedError') return failure('unsupported');
      // 확인 창을 닫았거나, 시간이 지났거나, 브라우저가 막았다 (NotAllowedError 등).
      return failure('cancelled');
    }
  }

  return {
    support,
    get registered() {
      return stored !== null;
    },
    register: () =>
      attempt(async () => {
        const bytes = await challenge();
        if (typeof bytes === 'string') return failure(bytes);
        const created = (await credentials!.create({
          publicKey: {
            challenge: bytes,
            rp: { id: rpId, name: RP_NAME },
            // 예제에는 수강생 계정이 없다. 실제 서비스에서는 수강생의 번호와 이름을 넣는다.
            user: { id: crypto.getRandomValues(new Uint8Array(16)), name: '수강생', displayName: '수강생' },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 },
            ],
            // 기기가 지문, 얼굴, 기기 암호로 사람을 확인해야만 서명하게 한다.
            authenticatorSelection: { userVerification: 'required', residentKey: 'discouraged' },
            attestation: 'none',
            timeout: TIMEOUT,
          },
        })) as PublicKeyCredential | null;
        if (!created) return failure('cancelled');
        const response = created.response as AuthenticatorAttestationResponse;
        const publicKey = response.getPublicKey();
        if (!publicKey) return failure('algorithm-unsupported');
        const answer = await ask('register', {
          clientDataJSON: encode(response.clientDataJSON),
          authenticatorData: encode(response.getAuthenticatorData()),
          credentialId: encode(created.rawId),
          publicKey: encode(publicKey),
          algorithm: response.getPublicKeyAlgorithm(),
        });
        const refused = refusal(answer);
        if (refused) return failure(refused);
        storage?.setItem(STORAGE_KEY, JSON.stringify(answer.credential));
        stored = readStored({ getItem: () => JSON.stringify(answer.credential), setItem() {}, removeItem() {} });
        return stored ? { success: true } : failure('unreachable');
      }),
    confirm: () =>
      attempt(async () => {
        const credential = stored;
        if (!credential) return failure('not-registered');
        const id = decode(credential.id);
        if (!id) return discard();
        const bytes = await challenge();
        if (typeof bytes === 'string') return failure(bytes);
        const asserted = (await credentials!.get({
          publicKey: {
            challenge: bytes,
            rpId,
            // 등록해 둔 그 패스키만 받는다.
            allowCredentials: [{ type: 'public-key', id }],
            userVerification: 'required',
            timeout: TIMEOUT,
          },
        })) as PublicKeyCredential | null;
        if (!asserted) return failure('cancelled');
        const response = asserted.response as AuthenticatorAssertionResponse;
        const answer = await ask('verify', {
          credential,
          clientDataJSON: encode(response.clientDataJSON),
          authenticatorData: encode(response.authenticatorData),
          signature: encode(response.signature),
        });
        const refused = refusal(answer);
        if (!refused) return { success: true };
        // 서버가 그 등록 기록을 더는 받지 않는다 (서버의 비밀 값이 바뀜). 쥐고 있어도 쓸 수 없다.
        return refused === 'credential-invalid' ? discard() : failure(refused);
      }),
    forget,
  };
}
