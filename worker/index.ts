// 배포한 화면의 Turnstile 토큰을 검증하는 Cloudflare Worker.
// 하는 일은 src/server/verifyEndpoint.ts 에 있고, 여기서는 Worker 의 설정값을 넘겨주기만 한다.
// 비밀 키(TURNSTILE_SECRET)는 `wrangler secret put` 으로 Worker 에만 넣는다. wrangler.toml 에 적지 않는다.
import { CHALLENGE_ACTION } from '../src/player/challenge.ts';
import { handleVerifyRequest, splitList } from '../src/server/verifyEndpoint.ts';

interface Env {
  /** Worker 의 비밀 값 */
  TURNSTILE_SECRET?: string;
  /** 요청을 받아 줄 화면의 출처 (wrangler.toml) */
  ALLOWED_ORIGINS?: string;
  /** 토큰을 받아들일 발급 주소 (wrangler.toml). 위젯의 허용 주소와 맞춘다 */
  TURNSTILE_HOSTNAMES?: string;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleVerifyRequest(request, {
      secret: env.TURNSTILE_SECRET,
      origins: splitList(env.ALLOWED_ORIGINS),
      claims: { action: CHALLENGE_ACTION, hostnames: splitList(env.TURNSTILE_HOSTNAMES) },
    });
  },
};
