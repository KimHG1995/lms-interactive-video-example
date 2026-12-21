// 화면이 보내는 감사 기록(의심 입력, 사람 확인, 누적 잠금, 브라우저 환경)을 받아 남긴다.
// 의심 기록은 화면에만 있으면 새로 고칠 때 사라지고, 화면 쪽 스크립트가 지울 수도 있다.
// 여기서는 받은 것을 정해 둔 모양으로 다듬어 sink 에 넘기기만 한다. Worker 에서는 console.log 로 남겨
// Cloudflare 의 Workers Logs 에 쌓이게 한다 (worker/index.ts).
//
// 이 주소는 누가 보냈는지 모른다 (예제에는 로그인이 없다). 그래서 기록을 보고 판정하거나 잠그지는 않는다.
// 실제 서비스에서는 LMS 백엔드가 로그인한 수강생의 기록으로 받아 쌓고, 그 수로 잠금을 판정한다.
import { admit } from './http.ts';

/** 남기는 기록 한 줄. 값은 글, 수, 참거짓만 들어간다. */
export interface AuditRecord {
  log: 'lms-audit';
  type: AuditType;
  /** 한 번 연 화면을 묶는 번호. 화면이 만든 값이라 사람을 가리키지는 않는다 */
  session: string;
  /** 요청을 보낸 화면의 출처 */
  origin: string;
  /** 기록의 종류 (예: pathless, locked) */
  kind: string;
  [field: string]: string | number | boolean;
}

export const AUDIT_TYPES = ['suspicion', 'challenge', 'lock', 'environment'] as const;
export type AuditType = (typeof AUDIT_TYPES)[number];

export interface AuditEndpointConfig {
  /** 요청을 받아 줄 화면의 출처 */
  origins: readonly string[];
  /** 다듬은 기록을 남기는 곳 */
  sink: (record: AuditRecord) => void;
}

const MAX_BODY_LENGTH = 4096;
const MAX_FIELDS = 16;
const MAX_TEXT = 200;
const FIELD_NAME = /^[a-zA-Z]{1,24}$/;
const SESSION = /^[\w-]{8,64}$/;
/** 서버가 채우는 값. 본문의 같은 이름은 버린다. */
const RESERVED = new Set(['log', 'type', 'session', 'origin']);

/** 기록에 실을 값만 고른다. 글은 자르고, 수가 아닌 수와 겹친 값은 버린다. */
function tidy(event: Record<string, unknown>): Record<string, string | number | boolean> {
  const fields: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [name, value] of Object.entries(event)) {
    if (count >= MAX_FIELDS) break;
    if (!FIELD_NAME.test(name) || RESERVED.has(name)) continue;
    if (typeof value === 'string') fields[name] = value.slice(0, MAX_TEXT);
    else if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) fields[name] = value;
    else continue;
    count += 1;
  }
  return fields;
}

export async function handleAuditRequest(request: Request, config: AuditEndpointConfig): Promise<Response> {
  const admitted = await admit(request, config.origins, MAX_BODY_LENGTH);
  if (admitted instanceof Response) return admitted;
  const { origin, body, reply, refuse } = admitted;

  const { session, type, event } = body;
  if (typeof session !== 'string' || !SESSION.test(session)) return refuse(400, 'bad-request');
  if (typeof type !== 'string' || !(AUDIT_TYPES as readonly string[]).includes(type)) return refuse(400, 'bad-request');
  if (typeof event !== 'object' || event === null || Array.isArray(event)) return refuse(400, 'bad-request');
  const fields = tidy(event as Record<string, unknown>);
  if (typeof fields.kind !== 'string' || fields.kind === '') return refuse(400, 'bad-request');

  config.sink({ ...fields, kind: fields.kind, log: 'lms-audit', type: type as AuditType, session, origin });
  return reply(204, null);
}
