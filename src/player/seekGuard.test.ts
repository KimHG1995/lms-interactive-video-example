import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createSeekGuard } from './seekGuard.ts';

/** from 초부터 to 초까지 끊김 없이 재생한 것처럼 시간을 흘린다. */
function watch(guard: ReturnType<typeof createSeekGuard>, from: number, to: number) {
  for (let t = from; t <= to; t += 0.25) guard.onTimeUpdate(t);
}

test('자유 탐색에서는 어디로 가든 막지 않는다', () => {
  const guard = createSeekGuard('free');
  watch(guard, 0, 5);

  assert.equal(guard.onSeek(40, 0), null);
});

test('본 곳까지만: 이미 본 구간으로는 되돌아갈 수 있다', () => {
  const guard = createSeekGuard('watched');
  watch(guard, 0, 20);

  assert.equal(guard.onSeek(8, 0), null);
});

test('본 곳까지만: 아직 안 본 곳으로 건너뛰면 있던 자리로 되돌린다', () => {
  const guard = createSeekGuard('watched');
  watch(guard, 0, 12);

  assert.equal(guard.onSeek(40, 0), 12);
});

test('되돌리는 이동 자체는 막지 않는다', () => {
  const guard = createSeekGuard('locked');
  watch(guard, 0, 12);
  const back = guard.onSeek(40, 0);

  assert.equal(back, 12);
  assert.equal(guard.onSeek(12, 10), null);
});

test('막힌 이동 직후에 들어온 시간 갱신은 시청 구간을 늘리지 않는다', () => {
  const guard = createSeekGuard('watched');
  watch(guard, 0, 12);
  guard.onSeek(40, 0);

  guard.onTimeUpdate(40);

  assert.equal(guard.maxWatched, 12);
});

test('되돌아온 뒤에 이어서 본 구간은 다시 시청으로 인정한다', () => {
  const guard = createSeekGuard('watched');
  watch(guard, 0, 12);
  guard.onSeek(40, 0);
  guard.onSeek(12, 10);

  watch(guard, 12, 15);

  assert.equal(guard.maxWatched, 15);
});

test('잠금: 뒤로 가는 이동도 되돌린다', () => {
  const guard = createSeekGuard('locked');
  watch(guard, 0, 30);

  assert.equal(guard.onSeek(5, 0), 30);
});

test('플레이어가 미리 알린 이동은 잠금이어도 허용한다 (오답이면 앞 장면으로 보내는 분기)', () => {
  const guard = createSeekGuard('locked');
  watch(guard, 0, 13);

  guard.expect(9, 1000);

  assert.equal(guard.onSeek(9, 1100), null);
});

test('미리 알린 이동은 잠깐만 유효하다', () => {
  const guard = createSeekGuard('watched');
  watch(guard, 0, 13);

  guard.expect(50, 1000);

  assert.equal(guard.onSeek(50, 9000), 13);
});

test('허용된 앞쪽 이동 뒤에 이어서 본 구간도 시청으로 인정한다', () => {
  const guard = createSeekGuard('watched');
  watch(guard, 0, 10);
  guard.expect(30, 0);
  guard.onSeek(30, 10);

  watch(guard, 30, 31);

  assert.equal(guard.maxWatched, 31);
});

test('끝까지 본 뒤 처음부터 다시 보는 것은 잠금이어도 허용한다', () => {
  const guard = createSeekGuard('locked');
  watch(guard, 0, 66);
  guard.onEnded();

  assert.equal(guard.onSeek(0, 0), null);
});

test('탐색 방식은 재생 중에 바꿀 수 있고, 그때까지 본 구간은 유지된다', () => {
  const guard = createSeekGuard('free');
  watch(guard, 0, 20);

  guard.setMode('watched');

  assert.equal(guard.onSeek(50, 0), 20);
  assert.equal(guard.onSeek(10, 0), null);
});
