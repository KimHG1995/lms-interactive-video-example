import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeSuspicion } from './suspicionText.ts';

test('의심 기록을 종류에 맞는 말로 적는다', () => {
  assert.equal(describeSuspicion({ kind: 'webdriver', at: 0 }), '브라우저가 자동화 도구로 조종되는 중이라고 밝힘');
  assert.equal(
    describeSuspicion({ kind: 'scripted', at: 12.4, target: '재생' }),
    '0:12 에 스크립트가 만든 클릭 (재생)',
  );
  assert.equal(
    describeSuspicion({ kind: 'pathless', at: 75, target: '정답 확인' }),
    '1:15 에 마우스가 오는 경로 없이 누른 클릭 (정답 확인)',
  );
  assert.equal(
    describeSuspicion({ kind: 'fast-answer', at: 31, value: 640 }),
    '0:31 의 문제를 보인 지 0.6초 만에 채점',
  );
  assert.equal(
    describeSuspicion({ kind: 'regular-answers', at: 150, value: 180 }),
    '문제마다 푸는 시간이 거의 같음 (차이 0.2초 이내)',
  );
});

test('누른 대상을 모르면 괄호를 붙이지 않는다', () => {
  assert.equal(describeSuspicion({ kind: 'scripted', at: 3 }), '0:03 에 스크립트가 만든 클릭');
  assert.equal(describeSuspicion({ kind: 'pathless', at: 3, target: '' }), '0:03 에 마우스가 오는 경로 없이 누른 클릭');
});
