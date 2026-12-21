// 의심 입력, 사람 확인, 누적 잠금의 기록을 서버로 보낸다 (src/server/auditEndpoint.ts 가 받는다).
// 화면에만 두면 새로 고칠 때 사라지고 화면 쪽 스크립트가 지울 수도 있어서, 일어난 그 자리에서 내보낸다.
// 수강을 방해하지 않게 답은 기다리지 않고, 보내지 못해도 넘어간다.
import type { AuditType } from '../server/auditEndpoint.ts';

export type Auditor = (type: AuditType, event: object) => void;

export interface AuditorOptions {
  fetcher?: typeof fetch;
  /** 한 번 연 화면의 기록을 묶는 번호. 없으면 새로 만든다 */
  session?: string;
}

export function createAuditor(url: string, { fetcher = fetch, session = crypto.randomUUID() }: AuditorOptions = {}): Auditor {
  return (type, event) => {
    if (!url) return;
    fetcher(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ session, type, event }),
      // 화면을 닫는 중에 보낸 것도 끝까지 가게 한다.
      keepalive: true,
    }).catch(() => {});
  };
}
