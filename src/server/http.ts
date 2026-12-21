// 배포한 화면이 부르는 주소들(토큰 검증, 감사 기록, 본인 확인)이 함께 쓰는 요청 처리.
// 표준 Request, Response 만 써서 Cloudflare Worker 에서도, 테스트나 다른 런타임에서도 그대로 돈다.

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

export interface Admitted {
  /** 요청을 보낸 화면의 출처 */
  origin: string;
  /** JSON 으로 읽은 본문 */
  body: Record<string, unknown>;
  /** 답을 만든다. body 가 null 이면 내용 없는 답이다. */
  reply(status: number, body: unknown, extra?: Record<string, string>): Response;
  /** 실패로 답한다: { success: false, errorCodes: [code] } */
  refuse(status: number, code: string): Response;
}

/**
 * 허용한 화면에서 온 POST 의 JSON 본문을 읽는다. 받을 수 없는 요청이면 돌려줄 답(Response)을 준다.
 * 출처(Origin) 확인은 다른 웹 페이지가 이 주소를 빌려 쓰지 못하게 하는 것이고, 브라우저 밖의 요청은 출처를 꾸밀 수 있다.
 */
export async function admit(request: Request, origins: readonly string[], limit: number): Promise<Admitted | Response> {
  const origin = request.headers.get('origin');
  const allowed = origin !== null && origins.includes(origin);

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

  const raw = await readBody(request, limit);
  if (raw === null) return refuse(413, 'payload-too-large');
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return refuse(400, 'bad-request');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return refuse(400, 'bad-request');
  return { origin, body: body as Record<string, unknown>, reply, refuse };
}
