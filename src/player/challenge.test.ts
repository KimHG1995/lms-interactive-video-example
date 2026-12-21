import assert from 'node:assert/strict';
import { test } from 'node:test';

import { challengeCause, createChallengeGate } from './challenge.ts';

test('스크립트 클릭과 경로 없는 클릭만 사람 확인을 띄운다', () => {
  assert.equal(challengeCause('scripted'), 'scripted');
  assert.equal(challengeCause('pathless'), 'pathless');
  assert.equal(challengeCause('robotic'), 'robotic');
  assert.equal(challengeCause('webdriver'), null);
  assert.equal(challengeCause('headless'), null);
  assert.equal(challengeCause('software-gpu'), null);
  assert.equal(challengeCause('no-input-play'), null);
  assert.equal(challengeCause('no-input-answer'), null);
  assert.equal(challengeCause('fast-answer'), null);
  assert.equal(challengeCause('regular-answers'), null);
});

test('처음에는 잠겨 있지 않다', () => {
  const gate = createChallengeGate();

  assert.equal(gate.phase, 'idle');
  assert.equal(gate.locked, false);
  assert.equal(gate.cause, null);
});

test('의심스러운 클릭이 오면 확인을 띄우고 잠근다', () => {
  const gate = createChallengeGate();

  assert.equal(gate.open('scripted', 1000), true);
  assert.equal(gate.phase, 'checking');
  assert.equal(gate.locked, true);
  assert.equal(gate.cause, 'scripted');
});

test('확인하는 동안 온 클릭은 새 확인을 띄우지 않는다', () => {
  const gate = createChallengeGate();
  gate.open('scripted', 1000);

  assert.equal(gate.open('pathless', 1200), false);
  assert.equal(gate.cause, 'scripted');
  assert.equal(gate.phase, 'checking');
});

test('위젯이 토큰을 내면 검증으로 넘어가고, 통과하면 풀리며 걸린 시간을 알려 준다', () => {
  const gate = createChallengeGate();
  gate.open('pathless', 1000);

  assert.equal(gate.solved(), true);
  assert.equal(gate.phase, 'verifying');
  assert.equal(gate.locked, true);
  assert.equal(gate.pass(3400), 2400);
  assert.equal(gate.phase, 'idle');
  assert.equal(gate.locked, false);
  assert.equal(gate.cause, null);
});

test('검증에 실패하면 잠근 채로 남고, 다시 시도하면 처음부터 확인한다', () => {
  const gate = createChallengeGate();
  gate.open('scripted', 1000);
  gate.solved();

  assert.equal(gate.fail(), true);
  assert.equal(gate.phase, 'failed');
  assert.equal(gate.locked, true);
  assert.equal(gate.retry(), true);
  assert.equal(gate.phase, 'checking');
  assert.equal(gate.cause, 'scripted');
});

test('다시 시도해서 통과하면 처음 띄운 때부터 걸린 시간을 센다', () => {
  const gate = createChallengeGate();
  gate.open('scripted', 1000);
  gate.fail();
  gate.retry();
  gate.solved();

  assert.equal(gate.pass(9000), 8000);
});

test('위젯이 실패해도 잠근 채로 남는다', () => {
  const gate = createChallengeGate();
  gate.open('scripted', 1000);

  assert.equal(gate.fail(), true);
  assert.equal(gate.phase, 'failed');
  assert.equal(gate.locked, true);
});

test('때가 맞지 않는 신호는 무시한다', () => {
  const gate = createChallengeGate();

  // 띄우지 않았는데 온 토큰과 실패
  assert.equal(gate.solved(), false);
  assert.equal(gate.fail(), false);
  assert.equal(gate.retry(), false);
  assert.equal(gate.pass(10), null);
  assert.equal(gate.phase, 'idle');

  // 토큰을 받기 전의 통과, 실패한 뒤에 늦게 온 토큰
  gate.open('scripted', 1000);
  assert.equal(gate.pass(1500), null);
  assert.equal(gate.retry(), false);
  gate.fail();
  assert.equal(gate.solved(), false);
  assert.equal(gate.fail(), false);
  assert.equal(gate.phase, 'failed');
});

test('통과한 뒤에 또 의심스러운 클릭이 오면 다시 띄운다', () => {
  const gate = createChallengeGate();
  gate.open('scripted', 1000);
  gate.solved();
  gate.pass(2000);

  assert.equal(gate.open('pathless', 5000), true);
  assert.equal(gate.cause, 'pathless');
  gate.solved();
  assert.equal(gate.pass(5600), 600);
});

test('정책을 끄면 어느 단계에서든 푼다', () => {
  for (const advance of [
    (gate: ReturnType<typeof createChallengeGate>) => void gate,
    (gate: ReturnType<typeof createChallengeGate>) => void gate.solved(),
    (gate: ReturnType<typeof createChallengeGate>) => void gate.fail(),
  ]) {
    const gate = createChallengeGate();
    gate.open('scripted', 1000);
    advance(gate);

    assert.equal(gate.release(), true);
    assert.equal(gate.phase, 'idle');
    assert.equal(gate.locked, false);
    assert.equal(gate.cause, null);
  }

  assert.equal(createChallengeGate().release(), false);
});
