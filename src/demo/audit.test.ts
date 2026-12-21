import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAuditor } from './audit.ts';

function fakeFetch(fail = false) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    if (fail) throw new TypeError('Failed to fetch');
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  return { fetcher, calls };
}

test('기록을 종류와 함께 감사 기록 주소로 보낸다', () => {
  const { fetcher, calls } = fakeFetch();
  const audit = createAuditor('./api/audit', { fetcher, session: 'session-1' });

  audit('suspicion', { kind: 'pathless', at: 12.4, target: '재생' });

  assert.equal(calls[0]?.url, './api/audit');
  assert.equal(calls[0]?.init.method, 'POST');
  assert.equal(calls[0]?.init.keepalive, true);
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), {
    session: 'session-1',
    type: 'suspicion',
    event: { kind: 'pathless', at: 12.4, target: '재생' },
  });
});

test('한 번 연 화면의 기록은 같은 묶음 번호로 간다', () => {
  const { fetcher, calls } = fakeFetch();
  const audit = createAuditor('./api/audit', { fetcher });

  audit('suspicion', { kind: 'scripted' });
  audit('lock', { kind: 'locked', strikes: 3 });

  const sessions = calls.map((call) => (JSON.parse(String(call.init.body)) as { session: string }).session);
  assert.equal(sessions[0], sessions[1]);
  assert.match(sessions[0] ?? '', /^[\w-]{8,64}$/);
});

test('주소가 없으면 아무것도 보내지 않는다', () => {
  const { fetcher, calls } = fakeFetch();
  const audit = createAuditor('', { fetcher });

  audit('suspicion', { kind: 'scripted' });

  assert.equal(calls.length, 0);
});

test('보내지 못해도 화면에는 오류를 내지 않는다', async () => {
  const { fetcher } = fakeFetch(true);
  const audit = createAuditor('./api/audit', { fetcher });

  audit('suspicion', { kind: 'scripted' });
  await new Promise((resolve) => setTimeout(resolve, 10)); // 거부된 약속이 처리되지 않은 채 남으면 테스트가 실패한다
});
