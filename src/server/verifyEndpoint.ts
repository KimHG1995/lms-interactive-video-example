// 배포한 화면(GitHub Pages)이 보낸 Turnstile 토큰을 검증해 주는 주소.
// 정적 호스팅에는 비밀 키를 둘 서버가 없어서 Cloudflare Worker 로 따로 띄운다 (worker/index.ts).
// 비밀 키는 Worker 의 비밀 값에만 있고, 화면 코드나 저장소, 빌드 결과에는 들어가지 않는다.
// 표준 Request, Response 만 써서 Worker 밖(테스트, 다른 런타임)에서도 그대로 돈다.
import { admit, splitList } from './http.ts';
import { type ExpectedClaims, enforceClaims, verifyTurnstileToken } from './siteverify.ts';

export { splitList };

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

/**
 * 허용한 화면에서 온 POST 만 받아 토큰을 검증한다.
 * 출처(Origin) 확인은 다른 웹 페이지가 이 주소를 빌려 쓰지 못하게 하는 것이고, 브라우저 밖의 요청은 출처를 꾸밀 수 있다.
 * 그런 요청을 막는 것은 토큰이다. 이 비밀 키와 짝인 위젯이, 허용한 주소에서, 이 용도로 낸 토큰만 통과한다.
 */
export async function handleVerifyRequest(request: Request, config: VerifyEndpointConfig): Promise<Response> {
  const admitted = await admit(request, config.origins, MAX_BODY_LENGTH);
  if (admitted instanceof Response) return admitted;
  const { body, reply, refuse } = admitted;

  const secret = config.secret?.trim();
  if (!secret) return refuse(200, 'keys-missing-secret');

  const result = await verifyTurnstileToken(body.token, secret, config.fetcher);
  return reply(200, enforceClaims(result, config.claims));
}
