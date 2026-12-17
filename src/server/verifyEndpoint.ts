// 배포한 화면(GitHub Pages)이 보낸 Turnstile 토큰을 검증해 주는 주소.
// 정적 호스팅에는 비밀 키를 둘 서버가 없어서 Cloudflare Worker 로 따로 띄운다 (worker/index.ts).
// 비밀 키는 Worker 의 비밀 값에만 있고, 화면 코드나 저장소, 빌드 결과에는 들어가지 않는다.
// 표준 Request, Response 만 써서 Worker 밖(테스트, 다른 런타임)에서도 그대로 돈다.
import { type ExpectedClaims, enforceClaims, verifyTurnstileToken } from './siteverify.ts';

export interface VerifyEndpointConfig {
  /** 실제 비밀 키 */
  secret: string | undefined;
  /** 요청을 받아 줄 화면의 출처 (예: https://kimhg1995.github.io) */
  origins: readonly string[];
  /** 토큰이 어떤 용도로, 어느 주소에서 발급됐어야 하는지 */
  claims: ExpectedClaims;
  fetcher?: typeof fetch;
}

/** 토큰은 2048자까지다. 그보다 훨씬 큰 본문은 다 읽지 않는다. */
const MAX_BODY_LENGTH = 8192;

/** 쉼표로 적은 설정값을 목록으로 읽는다. */
export function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** 본문을 한도까지만 읽는다. 넘으면 null */
async function readBody(request: Request, limit: number): Promise<string | null> {
  if (Number(request.headers.get('content-length')) > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let body = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return body + decoder.decode();
    body += decoder.decode(value, { stream: true });
    if (body.length > limit) {
      await reader.cancel();
      return null;
    }
  }
}

/**
 * 허용한 화면에서 온 POST 만 받아 토큰을 검증한다.
 * 출처(Origin) 확인은 다른 웹 페이지가 이 주소를 빌려 쓰지 못하게 하는 것이고, 브라우저 밖의 요청은 출처를 꾸밀 수 있다.
 * 그런 요청을 막는 것은 토큰이다. 이 비밀 키와 짝인 위젯이, 허용한 주소에서, 이 용도로 낸 토큰만 통과한다.
 */
export async function handleVerifyRequest(request: Request, config: VerifyEndpointConfig): Promise<Response> {
  const origin = request.headers.get('origin');
  const allowed = origin !== null && config.origins.includes(origin);

  const reply = (status: number, body: unknown, extra: Record<string, string> = {}) => {
    const headers = new Headers({ 'cache-control': 'no-store', ...extra });
    // 허용한 화면에만 답을 읽게 해 준다. 출처에 따라 답이 달라지므로 Vary 를 붙인다.
    if (allowed) {
      headers.set('access-control-allow-origin', origin);
      headers.set('vary', 'Origin');
    }
    if (body === null) return new Response(null, { status, headers });
    headers.set('content-type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(body), { status, headers });
  };
  const refuse = (status: number, code: string) => reply(status, { success: false, errorCodes: [code] });

  if (!allowed) return refuse(403, 'origin-not-allowed');
  if (request.method === 'OPTIONS') {
    return reply(204, null, {
      'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
    });
  }
  if (request.method !== 'POST') return refuse(405, 'method-not-allowed');

  const raw = await readBody(request, MAX_BODY_LENGTH);
  if (raw === null) return refuse(413, 'payload-too-large');
  let body: { token?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return refuse(400, 'bad-request');
  }
  if (typeof body !== 'object' || body === null) return refuse(400, 'bad-request');

  const secret = config.secret?.trim();
  if (!secret) return refuse(200, 'keys-missing-secret');

  const result = await verifyTurnstileToken(body.token, secret, config.fetcher);
  return reply(200, enforceClaims(result, config.claims));
}
