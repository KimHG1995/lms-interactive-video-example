// 배포한 화면이 부르는 주소를 한곳에서 나눈다. Cloudflare Worker (worker/index.ts) 가 이것을 그대로 쓴다.
//   /                    Turnstile 토큰 검증 (전부터 있던 주소라 그대로 둔다)
//   /audit               화면이 보내는 감사 기록
//   /presence/…          패스키 본인 확인
import { type AuditRecord, handleAuditRequest } from './auditEndpoint.ts';
import { type PresenceEndpointConfig, type PresenceRecord, handlePresenceRequest } from './presenceEndpoint.ts';
import { type VerifyEndpointConfig, handleVerifyRequest } from './verifyEndpoint.ts';

export interface ServerConfig {
  /** 요청을 받아 줄 화면의 출처 */
  origins: readonly string[];
  verify: Omit<VerifyEndpointConfig, 'origins'>;
  presence: Omit<PresenceEndpointConfig, 'origins' | 'sink'>;
  /** 감사 기록과 본인 확인 결과를 남기는 곳 */
  sink: (record: AuditRecord | PresenceRecord) => void;
}

export function handleRequest(request: Request, config: ServerConfig): Promise<Response> {
  const { origins, sink } = config;
  const parts = new URL(request.url).pathname.split('/').filter(Boolean);
  if (parts.length === 1 && parts[0] === 'audit') return handleAuditRequest(request, { origins, sink });
  if (parts.length === 2 && parts[0] === 'presence') {
    return handlePresenceRequest(request, { ...config.presence, origins, sink });
  }
  return handleVerifyRequest(request, { ...config.verify, origins });
}
