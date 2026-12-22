import assert from 'node:assert/strict';
import { test } from 'node:test';

import { countsAsStrike, createSuspicionTracker, environmentFindings } from './suspicion.ts';

const mouse = (x: number, y: number) => ({ x, y, trusted: true, pointerType: 'mouse', detail: 1 });

/** 사람이 마우스를 옮기듯 조금씩 여러 번 움직인다. 손은 출발할 때와 멈출 때 느려서 걸음이 고르지 않다. */
function glide(tracker: ReturnType<typeof createSuspicionTracker>, from: [number, number], to: [number, number]) {
  const steps = 16;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const eased = t * t * (3 - 2 * t);
    tracker.move({
      x: Math.round(from[0] + (to[0] - from[0]) * eased),
      y: Math.round(from[1] + (to[1] - from[1]) * eased),
    });
  }
}

/** 자동화 도구가 경로를 흉내 낼 때처럼, 출발점에서 도착점까지 똑같은 걸음으로 곧게 옮긴다. */
function march(
  tracker: ReturnType<typeof createSuspicionTracker>,
  from: [number, number],
  to: [number, number],
  steps: number,
) {
  for (let step = 1; step <= steps; step += 1) {
    tracker.move({
      x: Math.round(from[0] + ((to[0] - from[0]) * step) / steps),
      y: Math.round(from[1] + ((to[1] - from[1]) * step) / steps),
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
  // 사람이 마우스를 휙 옮기면 한 걸음이 크게 찍히지만, 멈추기까지 여러 걸음에 걸쳐 느려진다.
  const tracker = createSuspicionTracker();
  tracker.move({ x: 10, y: 10 });
  tracker.move({ x: 400, y: 300 }); // 빠르게 휙 옮김
  tracker.move({ x: 412, y: 306 });
  tracker.move({ x: 416, y: 308 });
  tracker.move({ x: 417, y: 308 });

  assert.equal(tracker.click(mouse(417, 308), 1000), null);
});

test('건너뛴 뒤 제자리에서 한 번 더 움직였다고 경로로 치지 않는다', () => {
  // 자동화 도구가 올려놓기(hover)를 한 다음 누르면 같은 자리에 이동 이벤트가 한 번 더 난다.
  const tracker = createSuspicionTracker();
  glide(tracker, [10, 10], [100, 100]);
  tracker.click(mouse(100, 100), 1000);

  tracker.move({ x: 480, y: 320 });
  tracker.move({ x: 480, y: 320 });
  tracker.move({ x: 480, y: 320 });
  tracker.move({ x: 480, y: 320 });
  assert.equal(tracker.click(mouse(480, 320), 2000), 'pathless');
});

test('건너뛴 뒤 한두 걸음만 더 움직인 것도 경로로 치지 않는다', () => {
  const tracker = createSuspicionTracker();
  glide(tracker, [10, 10], [100, 100]);
  tracker.click(mouse(100, 100), 1000);

  tracker.move({ x: 470, y: 314 });
  tracker.move({ x: 480, y: 320 });
  assert.equal(tracker.click(mouse(480, 320), 2000), 'pathless');

  tracker.move({ x: 200, y: 120 });
  tracker.move({ x: 204, y: 122 });
  tracker.move({ x: 207, y: 123 });
  assert.equal(tracker.click(mouse(207, 123), 3000), 'pathless');
});

test('건너뛴 뒤로 걸음이 이어지다 또 건너뛰면 거기서부터 다시 센다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 10, y: 10 });
  tracker.move({ x: 400, y: 300 });
  tracker.move({ x: 405, y: 303 });
  tracker.move({ x: 409, y: 305 });
  tracker.move({ x: 412, y: 306 });
  tracker.move({ x: 60, y: 40 }); // 다시 한 번에 옮겨 감
  tracker.move({ x: 63, y: 42 });

  assert.equal(tracker.click(mouse(63, 42), 1000), 'pathless');
});

test('포인터가 밖에 나갔다 오면 그 전에 건너뛴 것은 잊는다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 10, y: 10 });
  tracker.move({ x: 400, y: 300 });
  tracker.leave();
  tracker.move({ x: 120, y: 90 });

  assert.equal(tracker.click(mouse(121, 90), 1000), null);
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
  tracker.input(10_400);

  assert.deepEqual(tracker.answered('q1', 10_600), [{ kind: 'fast-answer', value: 600 }]);
});

test('읽을 시간을 두고 채점하면 기록하지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.questionShown('q1', 10_000);
  tracker.input(16_000);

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
    tracker.input(shown + took - 100);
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
    tracker.input(shown + took - 100);
    return tracker.answered(id, shown + took);
  };
  solve('q1', 0, 4000);
  solve('q2', 20_000, 9000);

  assert.deepEqual(solve('q3', 40_000, 6200), []);
});

test('같은 문제를 다시 풀 때는 다시 보인 때부터 잰다', () => {
  const tracker = createSuspicionTracker();
  tracker.questionShown('q1', 0);
  tracker.input(7000);
  tracker.answered('q1', 8000);
  tracker.questionShown('q1', 30_000);
  tracker.input(30_300);

  assert.deepEqual(tracker.answered('q1', 30_400), [{ kind: 'fast-answer', value: 400 }]);
});

// ── 기계적인 경로

test('똑같은 걸음으로 곧게 이어 와서 누른 클릭은 기록한다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 640, y: 300 });
  march(tracker, [640, 300], [100, 562], 25); // 자동화 도구의 mouse.move(x, y, { steps: 25 })

  assert.equal(tracker.click(mouse(100, 562), 1000), 'robotic');
});

test('기계적인 구간 뒤에 조금 더 움직였어도 기록한다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 40, y: 40 });
  march(tracker, [40, 40], [400, 280], 20);
  tracker.move({ x: 402, y: 283 });
  tracker.move({ x: 403, y: 283 });

  assert.equal(tracker.click(mouse(403, 283), 1000), 'robotic');
});

test('같은 걸음이 몇 번 이어진 것만으로는 기계적인 경로로 보지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 40, y: 40 });
  march(tracker, [40, 40], [240, 160], 8);

  assert.equal(tracker.click(mouse(240, 160), 1000), null);
});

test('천천히 한 칸씩 옮기는 것은 기계적인 경로로 보지 않는다', () => {
  const tracker = createSuspicionTracker();
  for (let x = 100; x <= 140; x += 1) tracker.move({ x, y: 200 }); // 느리게 움직이면 사람 손도 한 칸씩 고르게 찍힌다

  assert.equal(tracker.click(mouse(140, 200), 1000), null);
});

test('걸음이 조금씩 다른 경로는 곧게 이어져도 기계적인 경로로 보지 않는다', () => {
  const tracker = createSuspicionTracker();
  let x = 100;
  tracker.move({ x, y: 200 });
  // 평균은 같지만 걸음마다 한두 칸씩 흔들린다
  for (const step of [9, 12, 8, 11, 13, 9, 7, 12, 10, 8, 13, 9, 11, 7, 12, 10]) {
    x += step;
    tracker.move({ x, y: 200 });
  }

  assert.equal(tracker.click(mouse(x, 200), 1000), null);
});

test('기계적인 경로는 그 클릭에만 묻고, 다음 클릭은 새로 따진다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 640, y: 300 });
  march(tracker, [640, 300], [100, 562], 25);
  tracker.click(mouse(100, 562), 1000);

  glide(tracker, [100, 562], [320, 420]);
  assert.equal(tracker.click(mouse(320, 420), 3000), null);
});

test('한 번에 건너뛴 걸음으로 이어진 경로는 경로 없는 클릭으로 적는다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 0, y: 0 });
  march(tracker, [0, 0], [1600, 0], 16); // 걸음마다 100px

  assert.equal(tracker.click(mouse(1600, 0), 1000), 'pathless');
});

test('손가락으로 누른 것은 경로가 기계적이어도 따지지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.move({ x: 640, y: 300 });
  march(tracker, [640, 300], [100, 562], 25);

  assert.equal(tracker.click({ x: 100, y: 562, trusted: true, pointerType: 'touch', detail: 1 }, 1000), null);
});

// ── 입력 없는 재생과 채점

test('입력이 한 번도 없었는데 재생이 시작되면 기록한다', () => {
  const tracker = createSuspicionTracker();

  assert.equal(tracker.played(4000), 'no-input-play');
});

test('방금 누르거나 키를 눌러 시작한 재생은 의심하지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.input(4000);
  assert.equal(tracker.played(4120), null);

  glide(tracker, [10, 10], [100, 100]);
  tracker.click(mouse(100, 100), 20_000);
  assert.equal(tracker.played(20_300), null);
});

test('마지막 입력에서 한참 지나 시작된 재생은 기록한다', () => {
  const tracker = createSuspicionTracker();
  tracker.input(4000);

  assert.equal(tracker.played(8900), null);
  assert.equal(tracker.played(9100), 'no-input-play');
});

test('스크립트가 만든 클릭은 입력으로 치지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.click({ x: 0, y: 0, trusted: false, pointerType: '', detail: 0 }, 4000);

  assert.equal(tracker.played(4050), 'no-input-play');
});

test('문제가 보인 뒤로 입력이 없었는데 채점되면 기록한다', () => {
  const tracker = createSuspicionTracker();
  tracker.input(9000); // 문제가 나오기 전의 입력
  tracker.questionShown('q1', 10_000);

  assert.deepEqual(tracker.answered('q1', 16_000), [{ kind: 'no-input-answer', value: 6000 }]);
});

test('문제를 본 뒤에 입력이 있었으면 입력 없는 채점으로 보지 않는다', () => {
  const tracker = createSuspicionTracker();
  tracker.questionShown('q1', 10_000);
  glide(tracker, [10, 10], [100, 100]);
  tracker.click(mouse(100, 100), 15_000); // 보기를 고르는 클릭

  assert.deepEqual(tracker.answered('q1', 16_000), []);
});

// ── 브라우저 환경

test('브라우저가 스스로 밝히는 자동화 표시를 읽는다', () => {
  const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36';
  const gpu = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version)';

  assert.deepEqual(environmentFindings({ webdriver: false, userAgent: chrome, renderer: gpu }), []);
  assert.deepEqual(environmentFindings({ webdriver: true, userAgent: chrome, renderer: gpu }), ['webdriver']);
  assert.deepEqual(
    environmentFindings({ webdriver: false, userAgent: chrome.replace('Chrome/', 'HeadlessChrome/'), renderer: gpu }),
    ['headless'],
  );
});

test('화면 없는 서버에서 쓰는 소프트웨어 그래픽을 알아본다', () => {
  const base = { webdriver: false, userAgent: 'Mozilla/5.0 Chrome/156.0.0.0' };
  const software = [
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)',
    'Mesa/X.org, llvmpipe (LLVM 15.0.7, 256 bits)',
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)',
  ];
  for (const renderer of software) {
    assert.deepEqual(environmentFindings({ ...base, renderer }), ['software-gpu'], renderer);
  }
  // 그래픽 정보를 읽지 못한 것은 판단하지 않는다.
  assert.deepEqual(environmentFindings({ ...base, renderer: null }), []);
});

test('누적해서 잠글 의심과 참고로만 적을 의심을 가른다', () => {
  for (const kind of ['webdriver', 'headless', 'scripted', 'pathless', 'robotic', 'no-input-play', 'no-input-answer'] as const) {
    assert.equal(countsAsStrike(kind), true, kind);
  }
  // 사람도 흔히 걸리는 것은 세지 않는다: 가상 PC 의 소프트웨어 그래픽, 빨리 푼 문제
  for (const kind of ['software-gpu', 'fast-answer', 'regular-answers'] as const) {
    assert.equal(countsAsStrike(kind), false, kind);
  }
});

test('빈칸의 글과 키 간격에서 짚은 의심도 셀 것과 참고할 것을 가른다', () => {
  for (const kind of ['silent-text', 'scripted-text', 'inserted-text', 'uncomposed-hangul', 'fast-keys'] as const) {
    assert.equal(countsAsStrike(kind), true, kind);
  }
  // 사람도 흔히 하는 것은 세지 않는다: 붙여넣기. 고른 간격은 짧은 답에서 우연히 맞을 수 있다.
  for (const kind of ['pasted-text', 'regular-keys'] as const) {
    assert.equal(countsAsStrike(kind), false, kind);
  }
});
