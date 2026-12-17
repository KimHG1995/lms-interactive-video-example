import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createSuspicionTracker } from './suspicion.ts';

const mouse = (x: number, y: number) => ({ x, y, trusted: true, pointerType: 'mouse', detail: 1 });

/** 사람이 마우스를 옮기듯 조금씩 여러 번 움직인다. */
function glide(tracker: ReturnType<typeof createSuspicionTracker>, from: [number, number], to: [number, number]) {
  const steps = 12;
  for (let step = 1; step <= steps; step += 1) {
    tracker.move({
      x: from[0] + ((to[0] - from[0]) * step) / steps,
      y: from[1] + ((to[1] - from[1]) * step) / steps,
    });
  }
}

test('마우스를 옮겨 가서 누른 클릭은 의심하지 않는다', () => {
  const tracker = createSuspicionTracker();
  glide(tracker, [10, 10], [300, 200]);
  assert.equal(tracker.click(mouse(300, 200), 1000), null);
  glide(tracker, [300, 200], [520, 380]);
  assert.equal(tracker.click(mouse(520, 380), 3000), null);
});

test('스크립트가 만든 클릭(isTrusted 가 false)은 기록한다', () => {
  const tracker = createSuspicionTracker();

  assert.equal(tracker.click({ x: 0, y: 0, trusted: false, pointerType: '', detail: 0 }, 5000), 'scripted');
});

test('방금 한 입력에 딸려 나온 스크립트 클릭은 플레이어가 낸 것으로 보고 넘긴다', () => {
  const tracker = createSuspicionTracker();
  tracker.input(5000); // 예: 단추에 초점을 두고 스페이스를 누르면 H5P 가 click() 을 부른다

  assert.equal(tracker.click({ x: 0, y: 0, trusted: false, pointerType: '', detail: 0 }, 5030), null);
  assert.equal(tracker.click({ x: 0, y: 0, trusted: false, pointerType: '', detail: 0 }, 5600), 'scripted');
});

test('포인터가 한 번에 건너뛰어 와서 누른 클릭은 기록한다', () => {
  const tracker = createSuspicionTracker();
  glide(tracker, [10, 10], [100, 100]);
  tracker.click(mouse(100, 100), 1000);

  tracker.move({ x: 480, y: 320 }); // 사이 경로 없이 한 번에 옮겨 옴
  assert.equal(tracker.click(mouse(480, 320), 2000), 'pathless');
});

test('움직임 없이 다른 자리에서 난 클릭도 기록한다', () => {
  const tracker = createSuspicionTracker();
  glide(tracker, [10, 10], [100, 100]);
  tracker.click(mouse(100, 100), 1000);

  assert.equal(tracker.click(mouse(480, 320), 2000), 'pathless');
});

test('크게 움직인 뒤에도 조금씩 더 움직여 멈춘 뒤 눌렀으면 의심하지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 10, y: 10 });
  tracker.move({ x: 400, y: 300 }); // 빠르게 휙 옮김
  tracker.move({ x: 412, y: 306 });
  tracker.move({ x: 416, y: 308 });

  assert.equal(tracker.click(mouse(416, 308), 1000), null);
});

test('같은 자리에서 다시 누르는 것은 의심하지 않는다', () => {
  const tracker = createSuspicionTracker();
  glide(tracker, [10, 10], [100, 100]);
  tracker.click(mouse(100, 100), 1000);

  assert.equal(tracker.click(mouse(101, 100), 1400), null);
});

test('포인터가 어디 있었는지 모를 때(처음, 밖에 나갔다 온 뒤)의 클릭은 판단하지 않는다', () => {
  const tracker = createSuspicionTracker();
  assert.equal(tracker.click(mouse(480, 320), 1000), null);

  tracker.leave();
  assert.equal(tracker.click(mouse(60, 40), 2000), null);
});

test('손가락, 펜, 키보드로 누른 것은 경로를 따지지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.click(mouse(10, 10), 500);

  assert.equal(tracker.click({ x: 480, y: 320, trusted: true, pointerType: 'touch', detail: 1 }, 1000), null);
  assert.equal(tracker.click({ x: 80, y: 20, trusted: true, pointerType: 'pen', detail: 1 }, 2000), null);
  assert.equal(tracker.click({ x: 300, y: 300, trusted: true, pointerType: 'mouse', detail: 0 }, 3000), null);
});

test('문제가 보이고 곧바로 채점하면 기록한다', () => {
  const tracker = createSuspicionTracker();
  tracker.questionShown('q1', 10_000);

  assert.deepEqual(tracker.answered('q1', 10_600), [{ kind: 'fast-answer', value: 600 }]);
});

test('읽을 시간을 두고 채점하면 기록하지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.questionShown('q1', 10_000);

  assert.deepEqual(tracker.answered('q1', 16_500), []);
});

test('보인 적 없는 문제의 채점은 따지지 않는다', () => {
  const tracker = createSuspicionTracker();

  assert.deepEqual(tracker.answered('q9', 16_500), []);
});

test('세 문제 이상을 거의 같은 시간에 풀면 기록한다', () => {
  const tracker = createSuspicionTracker();
  const solve = (id: string, shown: number, took: number) => {
    tracker.questionShown(id, shown);
    return tracker.answered(id, shown + took);
  };

  assert.deepEqual(solve('q1', 0, 4000), []);
  assert.deepEqual(solve('q2', 20_000, 4100), []);
  assert.deepEqual(solve('q3', 40_000, 3950), [{ kind: 'regular-answers', value: 150 }]);
  // 한 번 알린 뒤에는 되풀이하지 않는다.
  assert.deepEqual(solve('q4', 60_000, 4050), []);
});

test('푸는 시간이 들쭉날쭉하면 기록하지 않는다', () => {
  const tracker = createSuspicionTracker();
  const solve = (id: string, shown: number, took: number) => {
    tracker.questionShown(id, shown);
    return tracker.answered(id, shown + took);
  };
  solve('q1', 0, 4000);
  solve('q2', 20_000, 9000);

  assert.deepEqual(solve('q3', 40_000, 6200), []);
});

test('같은 문제를 다시 풀 때는 다시 보인 때부터 잰다', () => {
  const tracker = createSuspicionTracker();
  tracker.questionShown('q1', 0);
  tracker.answered('q1', 8000);
  tracker.questionShown('q1', 30_000);

  assert.deepEqual(tracker.answered('q1', 30_400), [{ kind: 'fast-answer', value: 400 }]);
});
