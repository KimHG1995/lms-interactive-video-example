// 배포한 화면이 부르는 Cloudflare Worker. Turnstile 토큰을 검증하고, 감사 기록을 받고, 패스키 본인 확인을 맡는다.
// 하는 일은 src/server/ 에 있고, 여기서는 Worker 의 설정값을 넘겨주기만 한다.
// 비밀 값(TURNSTILE_SECRET, PRESENCE_SECRET)은 `wrangler secret put` 으로 Worker 에만 넣는다. wrangler.toml 에 적지 않는다.
import { CHALLENGE_ACTION } from '../src/player/challenge.ts';
import { splitList } from '../src/server/http.ts';
import { handleRequest } from '../src/server/routes.ts';

interface Env {
  /** Worker 의 비밀 값. Turnstile 비밀 키 */
  TURNSTILE_SECRET?: string;
  /** Worker 의 비밀 값. 패스키 도전값과 등록 기록을 서명한다 (아무 긴 임의 값) */
  PRESENCE_SECRET?: string;
  /** 요청을 받아 줄 화면의 출처 (wrangler.toml) */
  ALLOWED_ORIGINS?: string;
  /** 토큰을 받아들일 발급 주소 (wrangler.toml). 위젯의 허용 주소와 맞춘다 */
  TURNSTILE_HOSTNAMES?: string;
  /** 패스키를 묶어 둘 서비스 이름 (wrangler.toml). 화면의 호스트 이름이다 */
  PRESENCE_RP_IDS?: string;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, {
      origins: splitList(env.ALLOWED_ORIGINS),
      verify: {
        secret: env.TURNSTILE_SECRET,
        claims: { action: CHALLENGE_ACTION, hostnames: splitList(env.TURNSTILE_HOSTNAMES) },
      },
      presence: { secret: env.PRESENCE_SECRET, rpIds: splitList(env.PRESENCE_RP_IDS) },
      // 객체로 남기면 Workers Logs 가 값마다 찾아볼 수 있게 쌓는다 (wrangler.toml 의 observability).
      sink: (record) => console.log(record),
    });
  },
};
