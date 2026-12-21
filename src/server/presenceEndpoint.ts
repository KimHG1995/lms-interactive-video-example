// 패스키 본인 확인(presence.ts)을 화면이 부를 수 있는 주소로 내놓는다.
//   …/presence/challenge  서버가 서명한 도전값을 받는다
//   …/presence/register   새 패스키의 등록 응답을 내고, 봉인한 등록 기록을 받는다
//   …/presence/verify     등록 기록과 서명한 응답을 내고, 통과 여부를 받는다
// 등록과 확인의 결과는 서버가 스스로 기록한다 (sink). 화면이 보내는 감사 기록과 달리 꾸며 낼 수 없다.
import { admit } from './http.ts';
import { type PresenceConfig, issueChallenge, verifyAssertion, verifyRegistration } from './presence.ts';

/** 서버가 남기는 본인 확인 기록 */
export interface PresenceRecord {
  log: 'lms-audit';
  type: 'presence';
  kind: 'registered' | 'verified' | 'rejected';
  origin: string;
  /** 거절한 까닭 */
  code?: string;
}

export interface PresenceEndpointConfig {
  /** 도전값과 등록 기록을 서명하는 비밀 값. 없으면 본인 확인을 받지 않는다 */
  secret: string | undefined;
  /** 요청을 받아 줄 화면의 출처 */
  origins: readonly string[];
  /** 패스키를 묶어 둘 서비스 이름(RP ID) */
  rpIds: readonly string[];
  now?: () => number;
  sink?: (record: PresenceRecord) => void;
}

// 등록 기록과 서명을 함께 싣는다. RSA 키와 긴 자격 증명 번호까지 넉넉히 잡는다.
const MAX_BODY_LENGTH = 16384;

export async function handlePresenceRequest(request: Request, config: PresenceEndpointConfig): Promise<Response> {
  const admitted = await admit(request, config.origins, MAX_BODY_LENGTH);
  if (admitted instanceof Response) return admitted;
  const { origin, body, reply, refuse } = admitted;

  const secret = config.secret?.trim();
  if (!secret) return refuse(200, 'presence-unavailable');
  const presence: PresenceConfig = { secret, origins: config.origins, rpIds: config.rpIds, now: config.now };
  const note = (kind: PresenceRecord['kind'], code?: string) =>
    config.sink?.({ log: 'lms-audit', type: 'presence', kind, origin, ...(code ? { code } : {}) });

  switch (new URL(request.url).pathname.split('/').filter(Boolean).at(-1)) {
    case 'challenge':
      return reply(200, { success: true, challenge: await issueChallenge(presence) });
    case 'register': {
      const result = await verifyRegistration(body, presence);
      if (!result.success) {
        note('rejected', result.code);
        return refuse(200, result.code);
      }
      note('registered');
      return reply(200, result);
    }
    case 'verify': {
      const result = await verifyAssertion(body, presence);
      if (!result.success) {
        note('rejected', result.code);
        return refuse(200, result.code);
      }
      note('verified');
      return reply(200, result);
    }
    default:
      return refuse(404, 'not-found');
  }
}
