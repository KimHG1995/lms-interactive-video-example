import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEFAULT_POLICY,
  type PlayerPolicy,
  hiddenRates,
  parsePolicy,
  serializePolicy,
  skippingModeOf,
} from './policy.ts';

test('주소에 플래그가 없으면 기본 정책이다', () => {
  assert.deepEqual(parsePolicy(''), DEFAULT_POLICY);
});

test('기본 정책은 아무것도 막지 않는다', () => {
  assert.deepEqual(DEFAULT_POLICY, {
    seek: 'free',
    maxSpeed: 2,
    captions: true,
    fullscreen: true,
    pauseWhenHidden: false,
    requireAnswer: false,
    retry: true,
    solutions: true,
    contextMenu: true,
    detectAutomation: false,
  });
});

test('주소의 플래그를 정책으로 읽는다', () => {
  const policy = parsePolicy(
    '?seek=locked&speed=1.5&captions=0&fullscreen=0&pauseHidden=1&answer=1&retry=0&solutions=0&menu=0&auto=1',
  );

  assert.deepEqual(policy, {
    seek: 'locked',
    maxSpeed: 1.5,
    captions: false,
    fullscreen: false,
    pauseWhenHidden: true,
    requireAnswer: true,
    retry: false,
    solutions: false,
    contextMenu: false,
    detectAutomation: true,
  });
});

test('모르는 값은 무시하고 기본값을 쓴다', () => {
  const policy = parsePolicy(
    '?seek=whatever&speed=9&captions=maybe&fullscreen=&pauseHidden=yes&answer=2&retry=no&solutions=&menu=off&auto=on',
  );

  assert.deepEqual(policy, DEFAULT_POLICY);
});

test('기본값과 다른 플래그만 주소에 남긴다', () => {
  assert.equal(serializePolicy(DEFAULT_POLICY), '');
  assert.equal(
    serializePolicy({ ...DEFAULT_POLICY, seek: 'watched', maxSpeed: 1 }),
    'seek=watched&speed=1',
  );
  assert.equal(
    serializePolicy({ ...DEFAULT_POLICY, requireAnswer: true, retry: false, contextMenu: false }),
    'answer=1&retry=0&menu=0',
  );
  assert.equal(serializePolicy({ ...DEFAULT_POLICY, detectAutomation: true }), 'auto=1');
});

test('주소로 바꿨다가 다시 읽으면 같은 정책이다', () => {
  const strict: PlayerPolicy = {
    seek: 'locked',
    maxSpeed: 1,
    captions: false,
    fullscreen: false,
    pauseWhenHidden: true,
    requireAnswer: true,
    retry: false,
    solutions: false,
    contextMenu: false,
    detectAutomation: true,
  };

  assert.deepEqual(parsePolicy(`?${serializePolicy(strict)}`), strict);
});

test('탐색 방식을 H5P 의 preventSkippingMode 값으로 옮긴다', () => {
  assert.equal(skippingModeOf('free'), 'none');
  assert.equal(skippingModeOf('watched'), 'forward');
  assert.equal(skippingModeOf('locked'), 'both');
});

test('최고 배속보다 빠른 배속만 숨긴다', () => {
  assert.deepEqual(hiddenRates([0.5, 1, 1.25, 1.5, 2], 1.5), [2]);
  assert.deepEqual(hiddenRates([0.5, 1, 1.25, 1.5, 2], 2), []);
});
