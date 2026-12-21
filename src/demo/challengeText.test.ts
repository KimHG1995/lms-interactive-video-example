import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ChallengeEvent } from '../player/types.ts';
import { describeChallenge, summarizeChallenges } from './challengeText.ts';

test('사람 확인을 띄운 까닭을 함께 적는다', () => {
  assert.equal(
    describeChallenge({ kind: 'opened', cause: 'scripted', at: 12.4 }),
    '0:12 에 스크립트가 만든 클릭으로 사람 확인을 띄움',
  );
  assert.equal(
    describeChallenge({ kind: 'opened', cause: 'pathless', at: 75 }),
    '1:15 에 경로 없이 누른 클릭으로 사람 확인을 띄움',
  );
});

test('통과하면 걸린 시간과 서버 검증 여부를 적는다', () => {
  assert.equal(
    describeChallenge({ kind: 'passed', cause: 'scripted', at: 12, took: 1240, verified: true }),
    '0:12 의 사람 확인을 1.2초 만에 통과 (서버 검증 완료)',
  );
  assert.equal(
    describeChallenge({ kind: 'passed', cause: 'pathless', at: 12, took: 800, verified: false }),
    '0:12 의 사람 확인을 0.8초 만에 통과 (서버 검증 없음)',
  );
});

test('실패하면 까닭을 적고, 코드가 있으면 덧붙인다', () => {
  const failed = (reason: Extract<ChallengeEvent, { kind: 'failed' }>['reason'], code?: string) =>
    describeChallenge({ kind: 'failed', cause: 'scripted', at: 31, reason, code });

  assert.equal(failed('widget', '600010'), '0:31 의 사람 확인 실패: 위젯이 사람으로 확인하지 못함 (600010)');
  assert.equal(failed('rejected', 'invalid-input-response'), '0:31 의 사람 확인 실패: 서버가 확인 결과를 거절함 (invalid-input-response)');
  assert.equal(failed('unavailable'), '0:31 의 사람 확인 실패: 확인 도구를 불러오지 못함');
  assert.equal(failed('unsupported'), '0:31 의 사람 확인 실패: 지원하지 않는 브라우저');
  assert.equal(failed('unverified'), '0:31 의 사람 확인 실패: 서버에 검증을 요청하지 못함');
});

test('기록이 없으면 없다고 적는다', () => {
  assert.equal(summarizeChallenges([]), '없음');
});

test('띄운 횟수, 통과, 실패를 세고 마지막 기록을 덧붙인다', () => {
  const events: ChallengeEvent[] = [
    { kind: 'opened', cause: 'scripted', at: 3 },
    { kind: 'failed', cause: 'scripted', at: 3, reason: 'widget', code: '600010' },
    { kind: 'passed', cause: 'scripted', at: 3, took: 5200, verified: true },
    { kind: 'opened', cause: 'pathless', at: 20 },
  ];

  assert.equal(
    summarizeChallenges(events),
    '띄움 2회, 통과 1회, 실패 1회. 마지막: 0:20 에 경로 없이 누른 클릭으로 사람 확인을 띄움',
  );
});

test('기계적인 경로로 띄운 사람 확인도 까닭을 적는다', () => {
  assert.equal(
    describeChallenge({ kind: 'opened', cause: 'robotic', at: 8 }),
    '0:08 에 기계적인 경로로 누른 클릭으로 사람 확인을 띄움',
  );
});
