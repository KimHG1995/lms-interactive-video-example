import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeLock, lockBeforeChallengeNote, summarizeLocks } from './lockText.ts';

test('잠금의 경과를 종류에 맞는 말로 적는다', () => {
  assert.equal(
    describeLock({ kind: 'locked', at: 75, strikes: 3, cause: 'pathless' }),
    '1:15 에 의심 3회가 쌓여 잠금',
  );
  assert.equal(
    describeLock({ kind: 'released', at: 75, took: 12_400, by: 'identity' }),
    '1:15 의 잠금을 본인 확인으로 12.4초 만에 풂',
  );
  assert.equal(describeLock({ kind: 'released', at: 75, took: 3000, by: 'operator' }), '1:15 의 잠금을 운영자가 풀어 줌');
  assert.equal(describeLock({ kind: 'failed', at: 75 }), '1:15 의 잠금에서 본인 확인 실패');
  assert.equal(
    describeLock({ kind: 'failed', at: 75, code: 'cancelled' }),
    '1:15 의 잠금에서 본인 확인 실패 (cancelled)',
  );
});

test('잠근 횟수와 푼 횟수를 한 줄로 적는다', () => {
  assert.equal(summarizeLocks([]), '없음');
  assert.equal(
    summarizeLocks([
      { kind: 'locked', at: 20, strikes: 3, cause: 'scripted' },
      { kind: 'failed', at: 20, code: 'cancelled' },
      { kind: 'released', at: 20, took: 8000, by: 'identity' },
      { kind: 'locked', at: 41, strikes: 3, cause: 'robotic' },
    ]),
    '잠금 2회, 해제 1회, 확인 실패 1회. 마지막: 0:41 에 의심 3회가 쌓여 잠금',
  );
});

test('1회에 잠그도록 두고 사람 확인도 켜면, 사람 확인이 뜰 차례가 없다고 알린다', () => {
  assert.equal(
    lockBeforeChallengeNote({ challengeSuspicious: true, lockAfter: 1 }),
    '1회에 잠그면 첫 의심에서 바로 잠기므로 사람 확인(Turnstile)은 뜨지 않습니다. 사람 확인도 보려면 3회 이상으로 두거나 잠금을 끄세요.',
  );
  assert.equal(lockBeforeChallengeNote({ challengeSuspicious: true, lockAfter: 3 }), null);
  assert.equal(lockBeforeChallengeNote({ challengeSuspicious: true, lockAfter: 0 }), null);
  assert.equal(lockBeforeChallengeNote({ challengeSuspicious: false, lockAfter: 1 }), null);
});
