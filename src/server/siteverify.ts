// Turnstile 토큰을 서버에서 검증한다. 위젯이 낸 토큰은 이 검증을 거쳐야 뜻이 있다.
// (화면에서 "통과" 콜백만 믿으면 스크립트가 그 콜백을 직접 부르는 것으로 뚫린다.)
// 이 예제에서는 개발 서버(vite.config.ts)가 부르고, 실제 서비스에서는 LMS 백엔드가 같은 일을 하면 된다.
// https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** 토큰의 최대 길이. 이보다 길면 Cloudflare 가 낸 토큰이 아니다. */
export const MAX_TOKEN_LENGTH = 2048;

/** Cloudflare 가 공개한 시험용 비밀 키. 시험용 사이트 키가 낸 토큰만 받는다. */
export const TEST_SECRETS = {
  pass: '1x0000000000000000000000000000000AA',
  reject: '2x0000000000000000000000000000000AA',
} as const;

export interface SiteverifyResult {
  success: boolean;
  /** Cloudflare 의 오류 코드. 닿지 못했으면 siteverify-unreachable */
  errorCodes: string[];
  /** 위젯을 띄울 때 넘긴 action, cData. 서버가 기대한 값과 같은지 견줄 수 있다. */
  action?: string;
  cdata?: string;
  /** 위젯이 돈 주소 */
  hostname?: string;
}

const failed = (code: string): SiteverifyResult => ({ success: false, errorCodes: [code] });
const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** Cloudflare 의 시험용 키는 1x, 2x, 3x 로 시작한다. 실제 키는 0x 로 시작한다. */
const isTestKey = (key: string) => /^[1-3]x0+[A-Z]{2}$/.test(key);

/** 실제 키만 남긴다. 비었거나 시험용 키면 없는 것으로 본다. 파일에서 읽은 값의 공백과 줄바꿈은 떼어 낸다. */
function realKey(value: string | undefined): string | undefined {
  const key = value?.trim() ?? '';
  return key === '' || isTestKey(key) ? undefined : key;
}

/** 어떤 키로 돌지. 실제 키는 사이트 키와 비밀 키가 짝으로 있어야 한다. */
export type KeySetup =
  | { kind: 'test' }
  | { kind: 'live'; sitekey: string; secret: string }
  /** 한쪽만 있다. 시험용 키와 실제 키는 서로의 토큰을 거절하므로 섞어 쓸 수 없다. */
  | { kind: 'incomplete'; missing: 'sitekey' | 'secret' };

export function resolveKeys(sitekey: string | undefined, secret: string | undefined): KeySetup {
  const site = realKey(sitekey);
  const hidden = realKey(secret);
  if (site && hidden) return { kind: 'live', sitekey: site, secret: hidden };
  if (site) return { kind: 'incomplete', missing: 'secret' };
  if (hidden) return { kind: 'incomplete', missing: 'sitekey' };
  return { kind: 'test' };
}

/** 화면이 알아야 하는 키 상태 */
export type KeyState = 'test' | 'live' | 'no-secret' | 'no-sitekey';

/**
 * 화면 코드에 넣을 값. 비밀 키는 넘기지 않는다.
 * ownsVerification 은 이 서버가 토큰을 검증하는지다. 아니면 (정적 배포, LMS 백엔드) 비밀 키는 그쪽에 있으니 사이트 키만 본다.
 */
export function clientKeys(
  sitekey: string | undefined,
  secret: string | undefined,
  ownsVerification: boolean,
): { state: KeyState; sitekey: string } {
  if (!ownsVerification) {
    const site = realKey(sitekey);
    return site ? { state: 'live', sitekey: site } : { state: 'test', sitekey: '' };
  }
  const keys = resolveKeys(sitekey, secret);
  if (keys.kind === 'live') return { state: 'live', sitekey: keys.sitekey };
  if (keys.kind === 'incomplete') return { state: keys.missing === 'secret' ? 'no-secret' : 'no-sitekey', sitekey: '' };
  return { state: 'test', sitekey: '' };
}

/** 서버가 기대하는 토큰의 용도와 발급 주소 */
export interface ExpectedClaims {
  action: string;
  hostnames: readonly string[];
}

/**
 * Cloudflare 가 통과시킨 토큰이라도 이 용도로, 이 주소에서 받은 것인지 본다.
 * 같은 사이트 키로 다른 화면에서 받은 토큰을 가져다 쓰는 것을 막는다. 실제 키일 때만 쓴다
 * (시험용 비밀 키의 답에는 action 이 없고 hostname 이 example.com 이다).
 */
export function enforceClaims(result: SiteverifyResult, expected: ExpectedClaims): SiteverifyResult {
  if (!result.success) return result;
  if (result.action !== expected.action) return { ...result, success: false, errorCodes: ['action-mismatch'] };
  if (result.hostname === undefined || !expected.hostnames.includes(result.hostname)) {
    return { ...result, success: false, errorCodes: ['hostname-mismatch'] };
  }
  return result;
}

/** 쓸 비밀 키를 고른다. 정해 둔 키가 없으면 시험용 키를 쓰고, mode 가 reject 일 때만 늘 실패하는 키를 쓴다. */
export function pickSecret(configured: string | undefined, mode: unknown): string {
  if (configured) return configured;
  return mode === 'reject' ? TEST_SECRETS.reject : TEST_SECRETS.pass;
}

export async function verifyTurnstileToken(
  token: unknown,
  secret: string,
  fetcher: typeof fetch = fetch,
): Promise<SiteverifyResult> {
  if (typeof token !== 'string' || token === '') return failed('missing-input-response');
  if (token.length > MAX_TOKEN_LENGTH) return failed('invalid-input-response');

  let answer: Record<string, unknown>;
  try {
    const response = await fetcher(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
    });
    answer = (await response.json()) as Record<string, unknown>;
  } catch {
    return failed('siteverify-unreachable');
  }

  const codes = answer['error-codes'];
  const result: SiteverifyResult = {
    success: answer.success === true,
    errorCodes: Array.isArray(codes) ? codes.filter((code) => typeof code === 'string') : [],
  };
  const action = text(answer.action);
  const cdata = text(answer.cdata);
  const hostname = text(answer.hostname);
  if (action !== undefined) result.action = action;
  if (cdata !== undefined) result.cdata = cdata;
  if (hostname !== undefined) result.hostname = hostname;
  return result;
}
