import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KEY_LABELS, TURNSTILE_SCENARIOS, describeKeys, parseScenario, scenariosFor } from './turnstileTest.ts';

test('주소에 없거나 모르는 값이면 늘 통과하는 시험 키로 시작한다', () => {
  assert.equal(parseScenario(''), 'pass');
  assert.equal(parseScenario('?turnstile=nope'), 'pass');
  assert.equal(parseScenario('?captcha=1'), 'pass');
});

test('주소의 turnstile 값으로 시험 상황을 고른다', () => {
  assert.equal(parseScenario('?captcha=1&turnstile=block'), 'block');
  assert.equal(parseScenario('?turnstile=interactive'), 'interactive');
  assert.equal(parseScenario('?turnstile=reject'), 'reject');
});

test('서버 거절은 검증할 서버가 있을 때만 고를 수 있다', () => {
  assert.deepEqual(scenariosFor(true), ['pass', 'block', 'interactive', 'reject']);
  assert.deepEqual(scenariosFor(false), ['pass', 'block', 'interactive']);
});

test('시험 상황마다 Cloudflare 가 공개한 시험용 사이트 키를 쓴다', () => {
  assert.equal(TURNSTILE_SCENARIOS.pass.sitekey, '1x00000000000000000000AA');
  assert.equal(TURNSTILE_SCENARIOS.block.sitekey, '2x00000000000000000000AB');
  assert.equal(TURNSTILE_SCENARIOS.interactive.sitekey, '3x00000000000000000000FF');
  // 위젯은 통과하고, 서버 쪽에서 늘 실패하는 비밀 키로 거절한다.
  assert.equal(TURNSTILE_SCENARIOS.reject.sitekey, '1x00000000000000000000AA');
});

test('시험용 키로 돌면 실제 판정이 아니라고 알린다', () => {
  assert.equal(KEY_LABELS.test, '시험용 키');
  assert.equal(
    describeKeys('test', true),
    'Cloudflare 의 시험용 키라서 실제 판정은 하지 않고 정해진 결과만 냅니다. 위젯이 낸 토큰은 개발 서버가 검증합니다.',
  );
  assert.equal(
    describeKeys('test', false),
    'Cloudflare 의 시험용 키라서 실제 판정은 하지 않고 정해진 결과만 냅니다. 검증할 서버가 없어 위젯의 통과만 믿습니다.',
  );
});

test('실제 키로 돌면 Cloudflare 가 판정한다고 알린다', () => {
  assert.equal(KEY_LABELS.live, '실제 키');
  assert.equal(
    describeKeys('live', true),
    '실제 사이트 키라서 Cloudflare 가 직접 판정합니다. 위젯이 낸 토큰은 서버가 비밀 키로 검증합니다.',
  );
  assert.equal(
    describeKeys('live', false),
    '실제 사이트 키라서 Cloudflare 가 직접 판정합니다. 검증할 서버가 없어 위젯의 통과만 믿습니다.',
  );
});

test('키가 한쪽만 있으면 무엇이 빠졌는지 알린다', () => {
  assert.equal(KEY_LABELS['no-secret'], '설정 미완성 (비밀 키 없음)');
  assert.equal(KEY_LABELS['no-sitekey'], '설정 미완성 (사이트 키 없음)');
  assert.equal(
    describeKeys('no-secret', true),
    '사이트 키만 있고 비밀 키(TURNSTILE_SECRET)가 없습니다. 검증이 늘 실패하니 .env.development.local 을 확인해 주세요.',
  );
  assert.equal(
    describeKeys('no-sitekey', true),
    '비밀 키만 있고 사이트 키(VITE_TURNSTILE_SITEKEY)가 없습니다. 검증이 늘 실패하니 .env.development.local 을 확인해 주세요.',
  );
});

test('실제 키로 돌 때는 시험 상황을 고를 수 없다', () => {
  assert.deepEqual(scenariosFor(true, 'live'), []);
  assert.deepEqual(scenariosFor(true, 'no-secret'), []);
  assert.deepEqual(scenariosFor(true, 'no-sitekey'), []);
  assert.deepEqual(scenariosFor(true, 'test'), ['pass', 'block', 'interactive', 'reject']);
});
