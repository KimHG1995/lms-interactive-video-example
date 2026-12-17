import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pendingItem } from './answerGate.ts';

// 12초, 29초에 나오는 문항 두 개
const first = { from: 12, answered: false };
const second = { from: 29, answered: false };

test('문항이 나오기 전에는 막지 않는다', () => {
  assert.equal(pendingItem([first, second], 5), null);
  assert.equal(pendingItem([first, second], 11.9), null);
});

test('풀지 않은 문항이 나온 자리에서는 그 문항을 붙잡는다', () => {
  assert.deepEqual(pendingItem([first, second], 12), { item: first, passed: false });
  assert.deepEqual(pendingItem([first, second], 12.2), { item: first, passed: false });
});

test('풀지 않은 문항을 지나쳤으면 지나쳤다고 알린다', () => {
  assert.deepEqual(pendingItem([first, second], 13), { item: first, passed: true });
});

test('푼 문항은 지나갈 수 있다', () => {
  assert.equal(pendingItem([{ ...first, answered: true }, second], 20), null);
});

test('멀리 건너뛰어도 가장 이른 미응답 문항을 돌려준다', () => {
  assert.deepEqual(pendingItem([second, first], 50), { item: first, passed: true });
  assert.deepEqual(pendingItem([{ ...first, answered: true }, second], 50), { item: second, passed: true });
});

test('모두 풀었으면 막지 않는다', () => {
  assert.equal(pendingItem([{ ...first, answered: true }, { ...second, answered: true }], 60), null);
});

test('배속이 빠르면 문항이 나온 자리로 보는 폭을 넓힐 수 있다', () => {
  assert.equal(pendingItem([first], 12.5)?.passed, true);
  assert.equal(pendingItem([first], 12.5, 0.7)?.passed, false);
});
