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

test('새로 보는 의심도 종류에 맞는 말로 적는다', () => {
  assert.equal(describeSuspicion({ kind: 'headless', at: 0 }), '브라우저가 화면 없이 도는 중이라고 밝힘');
  assert.equal(
    describeSuspicion({ kind: 'software-gpu', at: 0, note: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' }),
    '그래픽을 소프트웨어로 그리는 브라우저 (화면 없는 서버, 가상 PC 에서 흔함)',
  );
  assert.equal(
    describeSuspicion({ kind: 'robotic', at: 9, target: '재생' }),
    '0:09 에 똑같은 걸음의 곧은 경로로 와서 누른 클릭 (재생)',
  );
  assert.equal(describeSuspicion({ kind: 'no-input-play', at: 31 }), '0:31 에 사용자 입력 없이 재생이 시작됨');
  assert.equal(
    describeSuspicion({ kind: 'no-input-answer', at: 75, value: 6200 }),
    '1:15 의 문제가 사용자 입력 없이 채점됨',
  );
});

test('빈칸의 글과 키 간격에서 짚은 의심을 종류에 맞는 말로 적는다', () => {
  assert.equal(
    describeSuspicion({ kind: 'silent-text', at: 75, value: 2 }),
    '1:15 에 빈칸의 글이 입력 없이 바뀜 (2자)',
  );
  assert.equal(
    describeSuspicion({ kind: 'scripted-text', at: 75, value: 2 }),
    '1:15 에 스크립트가 만든 입력으로 빈칸이 채워짐 (2자)',
  );
  assert.equal(
    describeSuspicion({ kind: 'inserted-text', at: 31, value: 10 }),
    '0:31 에 키를 누르지 않고 빈칸에 10자가 한 번에 들어옴',
  );
  assert.equal(
    describeSuspicion({ kind: 'uncomposed-hangul', at: 31, value: 1 }),
    '0:31 에 한글이 조합 과정 없이 빈칸에 들어옴',
  );
  assert.equal(describeSuspicion({ kind: 'pasted-text', at: 9, value: 4 }), '0:09 에 빈칸에 붙여 넣음 (4자)');
  assert.equal(
    describeSuspicion({ kind: 'fast-keys', at: 9, value: 12 }),
    '0:09 에 사람 손보다 빠르게 키가 이어짐 (간격 12ms 이내)',
  );
  assert.equal(
    describeSuspicion({ kind: 'regular-keys', at: 150, value: 2 }),
    '2:30 에 키 간격이 거의 같음 (차이 2ms 이내)',
  );
});
