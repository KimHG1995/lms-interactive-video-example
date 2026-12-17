import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addRanges, summarizeWatch } from './watchLog.ts';

test('처음에는 본 구간이 없다', () => {
  assert.deepEqual(summarizeWatch([], 60), { watchedSeconds: 0, watchedRanges: [], completionRate: 0 });
});

test('이어서 본 구간은 하나로 합친다', () => {
  const ranges = addRanges(addRanges([], [[0, 5]]), [[0, 9]]);

  assert.deepEqual(ranges, [[0, 9]]);
});

test('건너뛴 사이는 본 것으로 치지 않는다', () => {
  const ranges = addRanges([[0, 5]], [[60, 66]]);

  assert.deepEqual(ranges, [
    [0, 5],
    [60, 66],
  ]);
  assert.equal(summarizeWatch(ranges, 66).watchedSeconds, 11);
});

test('같은 구간을 다시 봐도 한 번만 센다', () => {
  const ranges = addRanges([[10, 20]], [[12, 18]]);

  assert.deepEqual(ranges, [[10, 20]]);
  assert.equal(summarizeWatch(ranges, 60).watchedSeconds, 10);
});

test('겹치는 구간은 합치고 시작 순서로 늘어놓는다', () => {
  const ranges = addRanges(
    [
      [30, 40],
      [0, 5],
    ],
    [
      [4, 12],
      [38, 45],
    ],
  );

  assert.deepEqual(ranges, [
    [0, 12],
    [30, 45],
  ]);
});

test('재생이 이어질 때 생기는 아주 짧은 틈은 메운다', () => {
  assert.deepEqual(addRanges([[0, 5]], [[5.1, 9]]), [[0, 9]]);
  assert.deepEqual(addRanges([[0, 5]], [[6, 9]]), [
    [0, 5],
    [6, 9],
  ]);
});

test('길이가 없는 구간은 버린다', () => {
  assert.deepEqual(addRanges([], [[7, 7]]), []);
});

test('시청률은 실제로 본 시간을 영상 길이로 나눈 값이다', () => {
  const summary = summarizeWatch(
    [
      [0, 20],
      [40, 53],
    ],
    66,
  );

  assert.equal(summary.watchedSeconds, 33);
  assert.equal(summary.completionRate, 0.5);
});

test('시청률은 1 을 넘지 않고, 영상 길이를 모르면 0 이다', () => {
  assert.equal(summarizeWatch([[0, 66.2]], 66).completionRate, 1);
  assert.equal(summarizeWatch([[0, 10]], 0).completionRate, 0);
});
